// The photo formats Tabi accepts. One list, used by the browser, the upload API and the import scripts.
// Originals are stored byte for byte, so any of these is kept exactly as shot; only the viewing copy is made from them.

const RAW = ['dng', 'cr2', 'cr3', 'crw', 'nef', 'nrw', 'arw', 'srf', 'sr2', 'orf', 'rw2', 'raf', 'pef', 'srw', 'raw', '3fr', 'erf', 'mef', 'mrw', 'x3f', 'dcr', 'kdc', 'rwl', 'iiq', 'fff']
const HEIC = ['heic', 'heif', 'hif']
const COMMON = ['jpg', 'jpeg', 'jpe', 'jfif', 'png', 'webp', 'gif', 'avif', 'bmp', 'tif', 'tiff']

const VIDEO = ['mp4', 'm4v', 'mov', 'qt', 'webm', 'mkv', 'avi', '3gp', '3g2', 'mpg', 'mpeg', 'mts', 'm2ts', 'ts', 'wmv', 'flv']

export const RAW_EXTS = new Set(RAW)
export const VIDEO_EXTS = new Set(VIDEO)
export const HEIC_EXTS = new Set(HEIC)
export const PHOTO_EXTS = new Set([...COMMON, ...HEIC, ...RAW])

// For the file picker, which needs extensions because RAW files have no standard type and some browsers report none.
export const ACCEPT = ['image/*', 'video/*', ...[...PHOTO_EXTS, ...VIDEO_EXTS].map((e) => `.${e}`)].join(',')

export const extension = (name: string) => /\.([A-Za-z0-9]{1,5})$/.exec(name)?.[1].toLowerCase() ?? ''
export const isRaw = (name: string) => RAW_EXTS.has(extension(name))
export const isHeic = (name: string, type = '') => HEIC_EXTS.has(extension(name)) || /^image\/hei[cf]/.test(type)
export const isPhoto = (name: string, type = '') => PHOTO_EXTS.has(extension(name)) || (type.startsWith('image/') && !extension(name))
export const isVideo = (name: string, type = '') => VIDEO_EXTS.has(extension(name)) || (type.startsWith('video/') && !extension(name))
// a photo or a video: everything Tabi keeps in the photo bank
export const isMedia = (name: string, type = '') => isPhoto(name, type) || isVideo(name, type)

const TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  avif: 'image/avif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif', hif: 'image/heif',
  dng: 'image/x-adobe-dng', cr2: 'image/x-canon-cr2', cr3: 'image/x-canon-cr3', crw: 'image/x-canon-crw', nef: 'image/x-nikon-nef',
  nrw: 'image/x-nikon-nrw', arw: 'image/x-sony-arw', srf: 'image/x-sony-srf', sr2: 'image/x-sony-sr2', orf: 'image/x-olympus-orf',
  rw2: 'image/x-panasonic-rw2', raf: 'image/x-fuji-raf', pef: 'image/x-pentax-pef', srw: 'image/x-samsung-srw',
  mp4: 'video/mp4', m4v: 'video/x-m4v', mov: 'video/quicktime', qt: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo',
  '3gp': 'video/3gpp', '3g2': 'video/3gpp2', mpg: 'video/mpeg', mpeg: 'video/mpeg', mts: 'video/mp2t', m2ts: 'video/mp2t', ts: 'video/mp2t', wmv: 'video/x-ms-wmv', flv: 'video/x-flv',
}

// The type the file is stored under. Decided from the name first, since browsers often report RAW and HEIC wrongly or not at all.
export const contentTypeFor = (name: string, reported = '') => TYPES[extension(name)] ?? (/^(image|video)\/[\w.+-]{1,40}$/.test(reported) ? reported : 'application/octet-stream')
