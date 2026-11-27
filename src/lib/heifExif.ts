// exifr only reads the EXIF of a HEIF file whose header names the "heic" brand. A .heif or .hif made by another camera (an AV1 or
// "mif1" one) has the same EXIF block inside but is skipped, so its date falls back to when the file was copied and the photo ends
// up outside the trip. This finds that block directly: in HEIF the EXIF item is `Exif\0\0` followed by an ordinary TIFF header.
export function exifTiffFromHeif(bytes: Uint8Array): Uint8Array | null {
  const end = bytes.length - 10
  for (let i = 0; i < end; i++) {
    if (bytes[i] !== 0x45 || bytes[i + 1] !== 0x78 || bytes[i + 2] !== 0x69 || bytes[i + 3] !== 0x66 || bytes[i + 4] !== 0 || bytes[i + 5] !== 0) continue
    const a = bytes[i + 6]
    const b = bytes[i + 7]
    const little = a === 0x49 && b === 0x49 && bytes[i + 8] === 0x2a && bytes[i + 9] === 0
    const big = a === 0x4d && b === 0x4d && bytes[i + 8] === 0 && bytes[i + 9] === 0x2a
    if (little || big) return bytes.subarray(i + 6)
  }
  return null
}
