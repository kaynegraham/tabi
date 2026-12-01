// Sorts photos into Tabi's categories on the device itself: a small image model (EfficientNet-Lite, trained on the
// 1,000 everyday ImageNet classes) says what is in the picture, an object detector (EfficientDet-Lite, trained on the
// 80 COCO classes) finds people and vehicles, and the guesses are
// mapped onto Food, Cars, Sights and the rest. Nothing is uploaded anywhere. The model files are served by Tabi and
// download once, the first time photos are sorted, then stay cached for offline use.
import type { ImageClassifier, ObjectDetector } from '@mediapipe/tasks-vision'

export interface Guess {
  category: string
  score: number
}

export interface Rated extends Guess {
  // how good the photo looks, 0 to 1: sharp, well exposed, colourful, with a clear subject
  quality: number
  // a 64-bit average hash as hex, for spotting near-duplicate shots
  look: string
}

const clamp = (n: number) => Math.max(0, Math.min(1, n))

// Measures the picture itself on a small copy: edge detail for sharpness, brightness and clipped pixels for exposure,
// and the Hasler and Süsstrunk colourfulness measure.
function measure(img: HTMLImageElement) {
  const side = 256
  const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(8, Math.round(img.naturalWidth * k))
  const h = Math.max(8, Math.round(img.naturalHeight * k))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h).data
  const grey = new Float32Array(w * h)
  let sum = 0
  let clipped = 0
  let rgS = 0, rgQ = 0, ybS = 0, ybQ = 0
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const R = d[i], G = d[i + 1], B = d[i + 2]
    const y = 0.299 * R + 0.587 * G + 0.114 * B
    grey[j] = y
    sum += y
    if (y < 8 || y > 248) clipped++
    const rg = R - G
    const yb = 0.5 * (R + G) - B
    rgS += rg; rgQ += rg * rg; ybS += yb; ybQ += yb * yb
  }
  const n = w * h
  // variance of the Laplacian: blurry photos have little edge detail
  let lapS = 0, lapQ = 0
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const l = grey[i - w] + grey[i + w] + grey[i - 1] + grey[i + 1] - 4 * grey[i]
      lapS += l
      lapQ += l * l
    }
  const m = (w - 2) * (h - 2)
  const lapVar = lapQ / m - (lapS / m) ** 2
  const sharp = clamp((Math.log10(lapVar + 1) - 1.5) / 1.5)
  const mean = sum / n
  const exposure = clamp(1 - Math.abs(mean - 120) / 120) * (1 - Math.min(1, (clipped / n) * 2))
  const sd = (s1: number, s2: number) => Math.sqrt(Math.max(0, s2 / n - (s1 / n) ** 2))
  const colour = clamp((Math.hypot(sd(rgS, rgQ), sd(ybS, ybQ)) + 0.3 * Math.hypot(rgS / n, ybS / n)) / 80)

  // average hash: an 8 by 8 greyscale copy, each pixel brighter or darker than the mean
  const t = document.createElement('canvas')
  t.width = 8
  t.height = 8
  const tc = t.getContext('2d', { willReadFrequently: true })!
  tc.drawImage(img, 0, 0, 8, 8)
  const s8 = tc.getImageData(0, 0, 8, 8).data
  const g8 = Array.from({ length: 64 }, (_, i) => 0.299 * s8[i * 4] + 0.587 * s8[i * 4 + 1] + 0.114 * s8[i * 4 + 2])
  const avg = g8.reduce((a, b) => a + b, 0) / 64
  let look = ''
  for (let i = 0; i < 64; i += 4) look += ((g8[i] > avg ? 8 : 0) | (g8[i + 1] > avg ? 4 : 0) | (g8[i + 2] > avg ? 2 : 0) | (g8[i + 3] > avg ? 1 : 0)).toString(16)
  return { sharp, exposure, colour, look }
}

// How many of the 64 bits differ between two looks; under about 8 is the same shot
export function lookDistance(a?: string, b?: string) {
  if (!a || !b || a.length !== b.length) return 64
  let n = 0
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16)
    while (x) {
      n += x & 1
      x >>= 1
    }
  }
  return n
}

// Words from the ImageNet labels, grouped by the Tabi category they point to. Earlier groups win a tie.
const WORDS: Record<string, string[]> = {
  Cars: ['sports car', 'license plate', 'convertible', 'racer', 'car wheel', 'grille', 'limousine', 'jeep', 'pickup', 'cab', 'beach wagon', 'minivan', 'model t', 'go-kart', 'police van', 'tow truck', 'ambulance', 'fire engine', 'disc brake', 'moped', 'motor scooter', 'crash helmet', 'car mirror', 'parking meter'],
  Transport: ['passenger car', 'locomotive', 'bullet train', 'streetcar', 'trolleybus', 'school bus', 'minibus', 'airliner', 'airship', 'warplane', 'wing', 'liner', 'container ship', 'speedboat', 'gondola', 'canoe', 'catamaran', 'trimaran', 'yawl', 'schooner', 'lifeboat', 'fireboat', 'freight car', 'mountain bike', 'bicycle', 'tricycle', 'unicycle', 'electric locomotive', 'steam locomotive', 'platform'],
  Food: ['pizza', 'cheeseburger', 'hotdog', 'burrito', 'ice cream', 'bagel', 'pretzel', 'french loaf', 'carbonara', 'chocolate sauce', 'dough', 'meat loaf', 'potpie', 'trifle', 'espresso', 'consomme', 'hot pot', 'guacamole', 'plate', 'mashed potato', 'cabbage', 'broccoli', 'cauliflower', 'cucumber', 'mushroom', 'orange', 'lemon', 'banana', 'pineapple', 'strawberry', 'pomegranate', 'fig', 'custard apple', 'jackfruit', 'granny smith', 'bell pepper', 'zucchini', 'squash', 'artichoke', 'corn', 'eggnog', 'red wine', 'beer glass', 'wine bottle', 'beer bottle', 'soup bowl', 'wok', 'frying pan', 'coffee mug', 'cup', 'teapot', 'restaurant', 'bakery', 'confectionery', 'cocktail shaker', 'goblet', 'butcher shop', 'ladle', 'spatula', 'dining table'],
  Sights: ['palace', 'monastery', 'mosque', 'church', 'stupa', 'bell cote', 'dome', 'castle', 'triumphal arch', 'obelisk', 'megalith', 'totem pole', 'fountain', 'pedestal', 'planetarium', 'library', 'suspension bridge', 'steel arch bridge', 'viaduct', 'pier', 'boathouse', 'thatch', 'tile roof', 'water tower', 'beacon', 'breakwater', 'dam', 'altar', 'throne', 'cinema', 'prison', 'pole', 'gong', 'chime', 'torch', 'lantern'],
  Nature: ['alp', 'cliff', 'coral reef', 'geyser', 'lakeside', 'promontory', 'sandbar', 'seashore', 'valley', 'volcano', 'daisy', 'slipper', 'rapeseed', 'hip', 'buckeye', 'acorn', 'hay', 'pot', 'greenhouse'],
  Hotel: ['four-poster', 'studio couch', 'quilt', 'sliding door', 'home theater', 'pillow', 'wardrobe', 'shower curtain', 'bathtub', 'tub', 'washbasin', 'toilet seat', 'window shade', 'lampshade', 'table lamp', 'medicine chest', 'radiator'],
  Shopping: ['shoe shop', 'toyshop', 'bookshop', 'grocery store', 'tobacco shop', 'barbershop', 'shopping cart', 'shopping basket', 'handbag', 'wallet', 'purse', 'jersey', 'sweatshirt', 'kimono', 'sunglasses', 'perfume', 'lipstick', 'price tag'],
  'Signs & menus': ['menu', 'street sign', 'web site', 'comic book', 'book jacket', 'envelope', 'scoreboard', 'packet', 'crossword', 'traffic light', 'billboard', 'slot', 'vending machine', 'binder'],
  People: ['groom', 'scuba diver', 'ballplayer', 'bow tie', 'suit', 'wig', 'mask'],
}

// whole words only, so "cab" does not catch "cabbage"
const MATCHERS = Object.entries(WORDS).map(([cat, words]) => [cat, new RegExp(`\\b(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`)] as const)

// ImageNet's first 398 classes are animals, which belong with nature on a trip
const ANIMALS = 398

export function categoryFor(labels: { index: number; categoryName: string; score: number }[]): Guess {
  const totals = new Map<string, number>()
  for (const l of labels) {
    const name = l.categoryName.toLowerCase()
    const hit = l.index < ANIMALS ? 'Nature' : MATCHERS.find(([, re]) => re.test(name))?.[0]
    if (hit) totals.set(hit, (totals.get(hit) ?? 0) + l.score)
  }
  const [category, score] = [...totals.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['Other', 0]
  return score >= 0.2 ? { category, score: Math.round(score * 100) / 100 } : { category: 'Other', score: Math.round(score * 100) / 100 }
}

// COCO objects that decide a photo on their own when they fill enough of it
const OBJECTS: Record<string, string> = { person: 'People', car: 'Cars', motorcycle: 'Cars', truck: 'Cars', bus: 'Transport', train: 'Transport', airplane: 'Transport', boat: 'Transport', bicycle: 'Transport' }

let models: Promise<{ classifier: ImageClassifier; objects: ObjectDetector }> | null = null

function load() {
  models ??= (async () => {
    const { FilesetResolver, ImageClassifier, ObjectDetector } = await import('@mediapipe/tasks-vision')
    const files = await FilesetResolver.forVisionTasks('/mediapipe')
    const [classifier, objects] = await Promise.all([
      ImageClassifier.createFromOptions(files, { baseOptions: { modelAssetPath: '/models/efficientnet_lite0.tflite', delegate: 'CPU' }, maxResults: 5, runningMode: 'IMAGE' }),
      ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: '/models/efficientdet_lite0.tflite', delegate: 'CPU' }, scoreThreshold: 0.45, maxResults: 10, categoryAllowlist: Object.keys(OBJECTS), runningMode: 'IMAGE' }),
    ])
    return { classifier, objects }
  })().catch((e) => {
    models = null
    throw e
  })
  return models
}

function image(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not open the photo'))
    img.src = src
  })
}

// What is in one photo. The scene model goes first; a person or vehicle that fills a fair part of the picture wins
// unless the scene is clearly something else (a plate of food with someone's hand in it is still food).
export async function guess(src: string): Promise<Rated> {
  const { classifier, objects } = await load()
  const img = await image(src)
  const scene = categoryFor(classifier.classify(img).classifications[0]?.categories ?? [])
  const area = img.naturalWidth * img.naturalHeight || 1
  const share = new Map<string, { share: number; score: number }>()
  for (const d of objects.detect(img).detections) {
    const cat = OBJECTS[d.categories[0]?.categoryName ?? '']
    if (!cat || !d.boundingBox) continue
    const cur = share.get(cat) ?? { share: 0, score: 0 }
    share.set(cat, { share: cur.share + (d.boundingBox.width * d.boundingBox.height) / area, score: Math.max(cur.score, d.categories[0].score) })
  }
  const [cat, best] = [...share.entries()].sort((a, b) => b[1].share - a[1].share)[0] ?? []
  const picked: Guess = cat && best.share > 0.08 && !(scene.score >= 0.6 && scene.category !== cat) ? { category: cat, score: Math.round(best.score * 100) / 100 } : scene
  const m = measure(img)
  // a clear subject (a person or car filling the frame, or a confident scene) makes a better post
  const subject = clamp(Math.max(best ? best.score * Math.min(1, best.share * 4) : 0, scene.score))
  const quality = Math.round((0.45 * m.sharp + 0.25 * m.exposure + 0.2 * m.colour + 0.1 * subject) * 100) / 100
  return { ...picked, quality, look: m.look }
}

// Loads the models ahead of a batch, so a failed download is reported once rather than for every photo.
export const prepare = () => load().then(() => undefined)

// Sorts a list one photo at a time, giving the page a moment between photos so scrolling stays smooth.
export async function sortAll<T extends { id: string; thumb: string }>(photos: T[], onEach: (p: T, g: Rated, done: number) => void, stopped: () => boolean = () => false) {
  let done = 0
  for (const p of photos) {
    if (stopped()) break
    if (!p.thumb) continue
    try {
      onEach(p, await guess(p.thumb), ++done)
    } catch {
      done++
    }
    await new Promise((r) => setTimeout(r, 30))
  }
  return done
}
