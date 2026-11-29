// Basic facts for popular destinations. Shown on Handy info with a reminder to check locally, because rules change.
// Anywhere not listed still works: the trip just gets the general page.

export type Drive = 'left' | 'right'

export interface Country {
  code: string
  name: string
  currency: string
  language: string
  // BCP 47 tag for reading phrases aloud
  speech?: string
  plugs: string
  volts: number
  emergency: string
  drive: Drive
  tipping: string
  zones: string[]
}

const c = (code: string, name: string, currency: string, language: string, speech: string | undefined, plugs: string, volts: number, emergency: string, drive: Drive, tipping: string, zones: string[]): Country => ({
  code,
  name,
  currency,
  language,
  speech,
  plugs,
  volts,
  emergency,
  drive,
  tipping,
  zones,
})

const EU_TIP = 'Service is often included. Rounding up or about 5 to 10% for good service is common.'
const NO_TIP = 'Not expected.'
const US_TIP = 'Expected: about 15 to 20% at restaurants and bars.'

export const COUNTRIES: Country[] = [
  c('AU', 'Australia', 'AUD', 'English', 'en-AU', 'I', 230, '000', 'left', NO_TIP, ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Perth', 'Australia/Adelaide', 'Australia/Darwin', 'Australia/Hobart']),
  c('NZ', 'New Zealand', 'NZD', 'English', 'en-NZ', 'I', 230, '111', 'left', NO_TIP, ['Pacific/Auckland']),
  c('JP', 'Japan', 'JPY', 'Japanese', 'ja-JP', 'A, B', 100, '110 police, 119 fire and ambulance', 'left', 'Not expected, and can cause confusion.', ['Asia/Tokyo']),
  c('KR', 'South Korea', 'KRW', 'Korean', 'ko-KR', 'C, F', 220, '112 police, 119 fire and ambulance', 'right', NO_TIP, ['Asia/Seoul']),
  c('CN', 'China', 'CNY', 'Mandarin Chinese', 'zh-CN', 'A, C, I', 220, '110 police, 120 ambulance, 119 fire', 'right', NO_TIP, ['Asia/Shanghai', 'Asia/Urumqi']),
  c('HK', 'Hong Kong', 'HKD', 'Cantonese and English', 'zh-HK', 'G', 220, '999', 'left', 'A 10% service charge is usual at restaurants.', ['Asia/Hong_Kong']),
  c('MO', 'Macau', 'MOP', 'Cantonese and Portuguese', 'zh-HK', 'G', 220, '999', 'left', 'A 10% service charge is usual at restaurants.', ['Asia/Macau']),
  c('TW', 'Taiwan', 'TWD', 'Mandarin Chinese', 'zh-TW', 'A, B', 110, '110 police, 119 fire and ambulance', 'right', NO_TIP, ['Asia/Taipei']),
  c('SG', 'Singapore', 'SGD', 'English, Malay, Mandarin and Tamil', 'en-SG', 'G', 230, '999 police, 995 ambulance', 'left', 'Not expected. Restaurants add a service charge.', ['Asia/Singapore']),
  c('MY', 'Malaysia', 'MYR', 'Malay', 'ms-MY', 'G', 240, '999', 'left', NO_TIP, ['Asia/Kuala_Lumpur', 'Asia/Kuching']),
  c('TH', 'Thailand', 'THB', 'Thai', 'th-TH', 'A, B, C, O', 220, '191 police, 1669 ambulance, 1155 tourist police', 'left', 'Small tips and rounding up are appreciated.', ['Asia/Bangkok']),
  c('VN', 'Vietnam', 'VND', 'Vietnamese', 'vi-VN', 'A, C', 220, '113 police, 115 ambulance', 'right', 'Not expected, appreciated in tourist areas.', ['Asia/Ho_Chi_Minh']),
  c('ID', 'Indonesia', 'IDR', 'Indonesian', 'id-ID', 'C, F', 230, '112', 'left', 'Not expected. Rounding up is appreciated.', ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura']),
  c('PH', 'Philippines', 'PHP', 'Filipino and English', 'fil-PH', 'A, B, C', 220, '911', 'right', 'About 10% where no service charge is added.', ['Asia/Manila']),
  c('KH', 'Cambodia', 'KHR', 'Khmer', 'km-KH', 'A, C, G', 230, '117 police, 119 ambulance', 'right', 'Small tips are appreciated.', ['Asia/Phnom_Penh']),
  c('IN', 'India', 'INR', 'Hindi and English', 'hi-IN', 'C, D, M', 230, '112', 'left', 'About 10% at restaurants if no service charge.', ['Asia/Kolkata', 'Asia/Calcutta']),
  c('LK', 'Sri Lanka', 'LKR', 'Sinhala and Tamil', 'si-LK', 'D, G, M', 230, '119 police, 1990 ambulance', 'left', 'About 10% if no service charge.', ['Asia/Colombo']),
  c('NP', 'Nepal', 'NPR', 'Nepali', 'ne-NP', 'C, D, M', 230, '100 police, 102 ambulance', 'left', 'About 10% is usual.', ['Asia/Kathmandu', 'Asia/Katmandu']),
  c('MV', 'Maldives', 'MVR', 'Dhivehi', undefined, 'G', 230, '119 police, 102 ambulance', 'left', 'A 10% service charge is usually added.', ['Indian/Maldives']),
  c('AE', 'United Arab Emirates', 'AED', 'Arabic', 'ar-AE', 'G', 230, '999 police, 998 ambulance', 'right', 'About 10 to 15% if no service charge.', ['Asia/Dubai']),
  c('QA', 'Qatar', 'QAR', 'Arabic', 'ar-QA', 'G', 240, '999', 'right', 'About 10% is common.', ['Asia/Qatar']),
  c('TR', 'Türkiye', 'TRY', 'Turkish', 'tr-TR', 'C, F', 230, '112', 'right', 'About 5 to 10% at restaurants.', ['Europe/Istanbul']),
  c('GR', 'Greece', 'EUR', 'Greek', 'el-GR', 'C, F', 230, '112', 'right', EU_TIP, ['Europe/Athens']),
  c('IT', 'Italy', 'EUR', 'Italian', 'it-IT', 'C, F, L', 230, '112', 'right', 'Coperto (cover charge) is common. Tipping is optional.', ['Europe/Rome']),
  c('ES', 'Spain', 'EUR', 'Spanish', 'es-ES', 'C, F', 230, '112', 'right', EU_TIP, ['Europe/Madrid', 'Atlantic/Canary']),
  c('PT', 'Portugal', 'EUR', 'Portuguese', 'pt-PT', 'C, F', 230, '112', 'right', EU_TIP, ['Europe/Lisbon', 'Atlantic/Madeira', 'Atlantic/Azores']),
  c('FR', 'France', 'EUR', 'French', 'fr-FR', 'C, E', 230, '112', 'right', 'Service is included. Leave small change for good service.', ['Europe/Paris']),
  c('DE', 'Germany', 'EUR', 'German', 'de-DE', 'C, F', 230, '112', 'right', 'Round up or about 5 to 10%.', ['Europe/Berlin']),
  c('AT', 'Austria', 'EUR', 'German', 'de-AT', 'C, F', 230, '112', 'right', 'Round up or about 5 to 10%.', ['Europe/Vienna']),
  c('CH', 'Switzerland', 'CHF', 'German, French and Italian', 'de-CH', 'C, J', 230, '112, 144 ambulance', 'right', 'Service is included. Rounding up is common.', ['Europe/Zurich']),
  c('NL', 'Netherlands', 'EUR', 'Dutch', 'nl-NL', 'C, F', 230, '112', 'right', EU_TIP, ['Europe/Amsterdam']),
  c('BE', 'Belgium', 'EUR', 'Dutch, French and German', 'nl-BE', 'C, E', 230, '112', 'right', EU_TIP, ['Europe/Brussels']),
  c('GB', 'United Kingdom', 'GBP', 'English', 'en-GB', 'G', 230, '999 or 112', 'left', 'About 10 to 12.5% at restaurants, often added.', ['Europe/London']),
  c('IE', 'Ireland', 'EUR', 'English and Irish', 'en-IE', 'G', 230, '112 or 999', 'left', 'About 10% at restaurants.', ['Europe/Dublin']),
  c('IS', 'Iceland', 'ISK', 'Icelandic', 'is-IS', 'C, F', 230, '112', 'right', NO_TIP, ['Atlantic/Reykjavik']),
  c('NO', 'Norway', 'NOK', 'Norwegian', 'nb-NO', 'C, F', 230, '112 police, 113 ambulance', 'right', 'Rounding up is enough.', ['Europe/Oslo']),
  c('SE', 'Sweden', 'SEK', 'Swedish', 'sv-SE', 'C, F', 230, '112', 'right', 'Rounding up is enough.', ['Europe/Stockholm']),
  c('DK', 'Denmark', 'DKK', 'Danish', 'da-DK', 'C, E, F, K', 230, '112', 'right', 'Service is included.', ['Europe/Copenhagen']),
  c('FI', 'Finland', 'EUR', 'Finnish and Swedish', 'fi-FI', 'C, F', 230, '112', 'right', NO_TIP, ['Europe/Helsinki']),
  c('CZ', 'Czechia', 'CZK', 'Czech', 'cs-CZ', 'C, E', 230, '112', 'right', 'About 10% at restaurants.', ['Europe/Prague']),
  c('PL', 'Poland', 'PLN', 'Polish', 'pl-PL', 'C, E', 230, '112', 'right', 'About 10% at restaurants.', ['Europe/Warsaw']),
  c('HU', 'Hungary', 'HUF', 'Hungarian', 'hu-HU', 'C, F', 230, '112', 'right', 'About 10%, check whether service is added.', ['Europe/Budapest']),
  c('HR', 'Croatia', 'EUR', 'Croatian', 'hr-HR', 'C, F', 230, '112', 'right', 'About 10% at restaurants.', ['Europe/Zagreb']),
  c('US', 'United States', 'USD', 'English', 'en-US', 'A, B', 120, '911', 'right', US_TIP, ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'America/Detroit']),
  c('CA', 'Canada', 'CAD', 'English and French', 'en-CA', 'A, B', 120, '911', 'right', US_TIP, ['America/Toronto', 'America/Vancouver', 'America/Edmonton', 'America/Winnipeg', 'America/Halifax', 'America/St_Johns', 'America/Montreal']),
  c('MX', 'Mexico', 'MXN', 'Spanish', 'es-MX', 'A, B', 127, '911', 'right', 'About 10 to 15% at restaurants.', ['America/Mexico_City', 'America/Cancun', 'America/Tijuana', 'America/Monterrey']),
  c('CR', 'Costa Rica', 'CRC', 'Spanish', 'es-CR', 'A, B', 120, '911', 'right', 'A 10% service charge is included.', ['America/Costa_Rica']),
  c('CO', 'Colombia', 'COP', 'Spanish', 'es-CO', 'A, B', 110, '123', 'right', 'About 10%, often suggested on the bill.', ['America/Bogota']),
  c('PE', 'Peru', 'PEN', 'Spanish', 'es-PE', 'A, C', 220, '105 police, 106 ambulance', 'right', 'About 10% at restaurants.', ['America/Lima']),
  c('BR', 'Brazil', 'BRL', 'Portuguese', 'pt-BR', 'C, N', 127, '190 police, 192 ambulance', 'right', 'A 10% service charge is usually added.', ['America/Sao_Paulo', 'America/Manaus', 'America/Fortaleza', 'America/Recife']),
  c('AR', 'Argentina', 'ARS', 'Spanish', 'es-AR', 'C, I', 220, '911', 'right', 'About 10% at restaurants.', ['America/Argentina/Buenos_Aires', 'America/Buenos_Aires']),
  c('CL', 'Chile', 'CLP', 'Spanish', 'es-CL', 'C, L', 220, '133 police, 131 ambulance', 'right', 'About 10%, often suggested on the bill.', ['America/Santiago']),
  c('ZA', 'South Africa', 'ZAR', 'English and many others', 'en-ZA', 'C, D, M, N', 230, '10111 police, 112 from a mobile', 'left', 'About 10 to 15% at restaurants.', ['Africa/Johannesburg']),
  c('KE', 'Kenya', 'KES', 'Swahili and English', 'sw-KE', 'G', 240, '999 or 112', 'left', 'About 10% if no service charge.', ['Africa/Nairobi']),
  c('TZ', 'Tanzania', 'TZS', 'Swahili and English', 'sw-TZ', 'D, G', 230, '112', 'left', 'About 10% is appreciated.', ['Africa/Dar_es_Salaam']),
  c('MA', 'Morocco', 'MAD', 'Arabic and French', 'ar-MA', 'C, E', 220, '19 police, 15 ambulance', 'right', 'About 10% at restaurants, small tips for help.', ['Africa/Casablanca']),
  c('EG', 'Egypt', 'EGP', 'Arabic', 'ar-EG', 'C, F', 220, '122 police, 123 ambulance', 'right', 'Tipping (baksheesh) is customary, about 10 to 15%.', ['Africa/Cairo']),
  c('FJ', 'Fiji', 'FJD', 'English, Fijian and Hindi', 'en-FJ', 'I', 240, '911', 'left', NO_TIP, ['Pacific/Fiji']),
]

const byCode = new Map(COUNTRIES.map((x) => [x.code, x]))
const byZone = new Map(COUNTRIES.flatMap((x) => x.zones.map((z) => [z, x.code] as const)))

export const country = (code?: string | null) => (code ? byCode.get(code.toUpperCase()) : undefined)

export const countryForZone = (zone?: string) => (zone ? byZone.get(zone) : undefined)

export const flag = (code: string) =>
  /^[A-Z]{2}$/i.test(code) ? String.fromCodePoint(...[...code.toUpperCase()].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🌍'

// The traveller's own country. The device's time zone says where they live far more reliably than the browser
// language (plenty of Australians have their browser set to en-GB or en-US), so it goes first.
export function homeCountry(): Country | undefined {
  const zone = typeof Intl === 'undefined' ? '' : Intl.DateTimeFormat().resolvedOptions().timeZone
  const fromZone = country(countryForZone(zone))
  if (fromZone) return fromZone
  for (const tag of typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])) {
    const region = tag.split('-')[1]
    if (region && byCode.has(region.toUpperCase())) return byCode.get(region.toUpperCase())
  }
  return undefined
}

// Countries people pick most, shown first in the picker before anything is typed.
export const POPULAR = ['JP', 'US', 'GB', 'FR', 'IT', 'TH', 'ID', 'NZ', 'KR', 'SG', 'VN', 'CN', 'ES', 'DE']

export const CURRENCIES = [...new Set(['AUD', 'USD', 'EUR', 'GBP', 'NZD', 'CAD', 'JPY', ...COUNTRIES.map((x) => x.currency)])].sort()
