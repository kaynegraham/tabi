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
export async function guess(src: string): Promise<Guess> {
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
  if (cat && best.share > 0.08 && !(scene.score >= 0.6 && scene.category !== cat)) return { category: cat, score: Math.round(best.score * 100) / 100 }
  return scene
}

// Loads the models ahead of a batch, so a failed download is reported once rather than for every photo.
export const prepare = () => load().then(() => undefined)

// Sorts a list one photo at a time, giving the page a moment between photos so scrolling stays smooth.
export async function sortAll<T extends { id: string; thumb: string }>(photos: T[], onEach: (p: T, g: Guess, done: number) => void) {
  let done = 0
  for (const p of photos) {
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
