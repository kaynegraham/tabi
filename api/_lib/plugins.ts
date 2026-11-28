// The optional extras an admin can switch on at /config. Shared by the server and the page, so it has no runtime imports.
// Each field can come from the page (saved in Firestore, readable only by the server) or from an environment variable.

export interface PluginField {
  name: string
  label: string
  env: string[]
  secret?: boolean
  required?: boolean
  placeholder?: string
  help?: string
  options?: string[]
}

export interface PluginDef {
  id: PluginId
  name: string
  emoji: string
  blurb: string
  fields: PluginField[]
  steps: string[]
  testable?: boolean
}

export type PluginId = 'ai' | 'flights' | 'photos' | 'google' | 'discover'

export const PLUGINS: PluginDef[] = [
  {
    id: 'ai',
    name: 'AI helper',
    emoji: '✨',
    blurb: 'Ask Tabi questions about the trip, snap and translate signs and menus, and read tickets and receipts.',
    fields: [
      { name: 'enabled', label: 'Switched on', env: ['PLUGIN_AI'], options: ['on', 'off'], placeholder: 'on', help: 'Turn it off without removing the keys.' },
      { name: 'monthlyLimit', label: 'Monthly limit per person', env: ['AI_MONTHLY_LIMIT'], placeholder: 'No limit', help: 'Requests each person can use per calendar month. Leave blank for no limit.' },
      { name: 'provider', label: 'Provider', env: ['AI_PROVIDER'], options: ['gemini', 'openai', 'anthropic'], required: true, help: 'Gemini has a free tier, so it is the easiest place to start.' },
      { name: 'apiKey', label: 'API key', env: ['GEMINI_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY'], secret: true, required: true },
      { name: 'model', label: 'Model (optional)', env: ['AI_MODEL'], placeholder: 'Leave blank for the default' },
      { name: 'baseUrl', label: 'Base URL (OpenAI-compatible only)', env: ['OPENAI_BASE_URL'], placeholder: 'https://api.openai.com/v1', help: 'For Groq, OpenRouter or another OpenAI-compatible service.' },
    ],
    steps: [
      'Gemini: open aistudio.google.com, sign in, choose Get API key, then Create API key.',
      'OpenAI-compatible: create a key with your provider and fill in its base URL.',
      'Anthropic: console.anthropic.com, Settings, API keys, Create key.',
      'Set a monthly spend limit with the provider. Tabi also limits each person to 40 AI requests an hour.',
    ],
    testable: true,
  },
  {
    id: 'flights',
    name: 'Live flight status',
    emoji: '✈️',
    blurb: 'Fill in a flight from its number and date, then show gates, terminals and delays.',
    fields: [
      { name: 'enabled', label: 'Switched on', env: ['PLUGIN_FLIGHTS'], options: ['on', 'off'], placeholder: 'on', help: 'Turn it off without removing the keys.' },
      { name: 'monthlyLimit', label: 'Monthly limit per person', env: ['FLIGHTS_MONTHLY_LIMIT'], placeholder: 'No limit', help: 'Flight lookups each person can use per calendar month. Leave blank for no limit.' },
      { name: 'apiKey', label: 'RapidAPI key', env: ['RAPIDAPI_KEY'], secret: true, required: true },
    ],
    steps: [
      'Create a free account at rapidapi.com.',
      'Search for AeroDataBox, open it and subscribe to the Basic (free) plan.',
      'Copy the X-RapidAPI-Key shown in the code examples.',
    ],
    testable: true,
  },
  {
    id: 'photos',
    name: 'Full-size photos and videos',
    emoji: '📸',
    blurb: 'Keep originals and videos in Cloudflare R2. Without it, photos are shrunk and kept inside the database.',
    fields: [
      { name: 'enabled', label: 'Switched on', env: ['PLUGIN_PHOTOS'], options: ['on', 'off'], placeholder: 'on', help: 'Turn it off without removing the keys.' },
      { name: 'monthlyLimit', label: 'Monthly limit per person', env: ['PHOTOS_MONTHLY_LIMIT'], placeholder: 'No limit', help: 'Uploads each person can use per calendar month. Leave blank for no limit.' },
      { name: 'accountId', label: 'Account ID', env: ['R2_ACCOUNT_ID'], required: true },
      { name: 'accessKeyId', label: 'Access key ID', env: ['R2_ACCESS_KEY_ID'], required: true },
      { name: 'secretAccessKey', label: 'Secret access key', env: ['R2_SECRET_ACCESS_KEY'], secret: true, required: true },
      { name: 'bucket', label: 'Bucket name', env: ['R2_BUCKET'], required: true },
      { name: 'endpoint', label: 'Endpoint (optional)', env: ['R2_ENDPOINT'], placeholder: 'Only for the EU jurisdiction or another S3 server' },
      { name: 'maxFileMb', label: 'Largest file in MB (optional)', env: ['R2_MAX_FILE_MB'], placeholder: '2048' },
    ],
    steps: [
      'In the Cloudflare dashboard open R2 Object Storage and create a bucket.',
      'In the bucket settings add a CORS policy allowing GET and PUT from your site address, with the ETag header exposed.',
      'Back on the R2 page choose Manage API tokens, create a token with Object Read and Write for that bucket.',
      'Copy the account ID, access key ID and secret access key shown once at the end.',
    ],
    testable: true,
  },
  {
    id: 'google',
    name: 'Google Calendar and Drive',
    emoji: '📅',
    blurb: 'Sync the plan to a Google Calendar and import photos from Google Drive.',
    fields: [
      { name: 'enabled', label: 'Switched on', env: ['PLUGIN_GOOGLE'], options: ['on', 'off'], placeholder: 'on', help: 'Turn it off without removing the keys.' },
      { name: 'clientId', label: 'OAuth client ID', env: ['GOOGLE_CLIENT_ID', 'VITE_GOOGLE_CLIENT_ID'], required: true, placeholder: '…apps.googleusercontent.com', help: 'Not a secret. It is sent to the browser.' },
    ],
    steps: [
      'In Google Cloud console pick the same project as Firebase and enable the Google Calendar API and Google Drive API.',
      'Google Auth platform: fill in Branding, set Audience to External, and add the people who will use it as test users.',
      'Clients: create a Web application client with your site address under Authorized JavaScript origins.',
      'Copy the client ID. The client secret is not needed.',
    ],
  },
  {
    id: 'discover',
    name: 'Discover nearby',
    emoji: '🧭',
    blurb: 'Suggestions for things to do near each stop, from OpenStreetMap and Wikipedia. No key needed.',
    fields: [{ name: 'enabled', label: 'Turned on', env: ['DISCOVER'], options: ['on', 'off'], placeholder: 'on' }],
    steps: ['Nothing to set up. Turn it off here if you would rather not call OpenStreetMap and Wikipedia.'],
  },
]

export const pluginDef = (id: string) => PLUGINS.find((p) => p.id === id)

export interface FieldStatus {
  set: boolean
  source: 'page' | 'env' | null
  value?: string
}

export interface PluginStatus {
  id: PluginId
  on: boolean
  fields: Record<string, FieldStatus>
}

export interface PublicFlags {
  ai: boolean
  flights: boolean
  photos: boolean
  google: boolean
  discover: boolean
  googleClientId?: string
}
