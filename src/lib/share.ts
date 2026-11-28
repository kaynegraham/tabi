const MAPS = /google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.apple\.com/i

// Turns whatever a share sheet hands over (a title, some text, a url) into idea fields.
export function parseShare(title: string, text: string, url: string) {
  const all = [title, text, url].join('\n')
  const found = url || all.match(/https?:\/\/\S+/)?.[0] || ''
  const name = [title, text]
    .flatMap((s) => s.split('\n'))
    .map((s) => s.replace(/https?:\/\/\S+/g, '').trim())
    .find(Boolean)
  const isMaps = MAPS.test(found)
  return { title: name ?? '', mapsUrl: isMaps ? found : '', link: isMaps ? '' : found }
}
