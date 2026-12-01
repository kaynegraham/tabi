# Self-hosting Tabi

Tabi runs on your own Firebase project, so your trips live in your account and nobody else's. The free Spark plan covers a group of friends planning a few trips a year.

You need:

- A Google account for Firebase
- Node.js 24.12 or newer on your computer, for the setup script
- Somewhere to run it: Docker on any server or NAS, or a free Vercel account

Setup takes about fifteen minutes.

## 1. Get the code

```bash
git clone https://github.com/kaynegraham/tabi.git
cd tabi
npm ci
```

## 2. Run the setup script

```bash
npm run setup
```

It walks you through the Firebase console one step at a time. In short, it asks you to:

1. **Create a project** at [console.firebase.google.com](https://console.firebase.google.com). Google Analytics is not needed.
2. **Turn on sign-in.** Build > Authentication > Get started. Under **Sign-in method**, enable **Email/Password** (and **Google** if you want it).
3. **Create the database.** Build > Firestore Database > Create database. Pick a location near you and start in **production mode**.
4. **Register a web app.** Project settings (the gear) > General > Your apps > the `</>` button. Copy the `firebaseConfig` block and paste it into the script.
5. **Download a service account key.** Project settings > Service accounts > **Generate new private key**, then give the script the path to the downloaded file.
6. **Name the admins.** These are the email addresses that can open the plugins page at `/config`.

The script then writes `.env` (readable only by you, and ignored by git) and publishes the security rules to your project.

If publishing the rules fails, copy the contents of `firestore.rules` into Firestore Database > **Rules** and press **Publish**. To publish them from GitHub Actions instead, use [`examples/workflows/deploy-firestore-rules.yml`](../examples/workflows/deploy-firestore-rules.yml) from a private repo.

## 3. Start it

### Option A: Docker

```bash
docker compose up -d --build
```

Open <http://localhost:3000>. The container reads `.env` on start, so after changing a value run `docker compose up -d` again. There's no need to rebuild.

To serve it on a domain, put it behind whatever reverse proxy you already use and point it at port 3000. Tabi needs HTTPS for sign-in, the camera and installing to the home screen. [Putting Tabi on a domain](REVERSE_PROXY.md) has step-by-step setups for Nginx Proxy Manager, Caddy, nginx and Cloudflare Tunnel.

To run it without Compose:

```bash
docker build -t tabi .
```

```bash
docker run -d --name tabi --env-file .env -p 3000:3000 --restart unless-stopped tabi
```

### Option B: Vercel

1. Push your copy to GitHub, then in Vercel choose **Add New > Project** and import it. Leave the build settings as they are.
2. Before the first deploy, open **Environment Variables** and add every line from your `.env` (name on the left, value on the right). Apply them to Production, and to Preview if you use preview deployments.
3. Deploy. Vercel gives you a `*.vercel.app` address; add your own domain under **Settings > Domains** if you have one.

**Preview deployments.** Vercel builds a preview for every branch and pull request, and by default previews get the same variables as production, so they would read and write your real trips. Either give the Preview environment its own Firebase project (a second set of `FIREBASE_*` values and its own service account), or set `DEMO_MODE=true` for Preview so previews only offer the demo. Also add the preview domain to Authorized domains only if you want to sign in on previews.

**Moving to a new domain.** In Vercel, add the new domain, then open the old one under **Settings > Domains**, choose **Edit**, and set it to redirect to the new domain with a 308 (permanent) redirect. With Docker behind Caddy, a block like `old.example.com { redir https://new.example.com{uri} permanent }` does the same. Keep the old domain in Firebase Authorized domains until everyone has the new address, then update `APP_URL`.

### Option C: plain Node

```bash
npm run build && npm run build:server && npm start
```

## 4. Allow your domain to sign in

In Firebase, open Authentication > Settings > **Authorized domains** and add the domain you serve Tabi from (for example `trips.example.com` or `your-app.vercel.app`). `localhost` is already there. Without this, Google sign-in shows an "unauthorized domain" error.

## 5. Sign in and switch on plugins

Create an account with one of your admin emails, then open **Account > Plugins and settings** (or go to `/config`). Each plugin has its own setup steps on the page:

| Plugin | What it adds | Needs |
| --- | --- | --- |
| AI helper | Ask Tabi, Lens, reading tickets and receipts | A Gemini (free tier), OpenAI-compatible or Anthropic key |
| Live flight status | Gates, terminals and delays from a flight number | A free RapidAPI key for AeroDataBox |
| Full-size photos and videos | Originals and video kept in Cloudflare R2 | An R2 bucket and API token |
| Google Calendar and Drive | Calendar sync and Drive photo import | A Google OAuth client ID |
| Discover nearby | Suggestions from OpenStreetMap and Wikipedia | Nothing, on by default |

Keys saved on that page are stored in a part of Firestore that the security rules keep away from every browser. Only the server can read them. If you prefer environment variables, the names are in `.env.example`.

Each plugin has an on/off switch, and the paid ones have an optional monthly limit per person, which is worth setting on a copy other people sign up to. More detail: [Google Calendar and Drive](GOOGLE.md), [full-size photos](PHOTO_STORAGE.md), and [backups](BACKUPS.md).

## Sign-in emails

Out of the box, Firebase sends its own plain emails for confirming an address, resetting a password and sign-in links. To send them in Tabi's style from your own address:

1. Create a free [Resend](https://resend.com) account, add your domain and add the DNS records it gives you. Wait until it shows as verified.
2. Create an API key and set `RESEND_API_KEY`, plus `EMAIL_FROM` (for example `Tabi <hello@your-domain.com>`) and optionally `EMAIL_REPLY_TO`. The service account must be set too.
3. In Firebase, open Authentication > Templates. For each template press the pencil, then **Customise action URL**, and enter `https://your-domain/auth/action`. Links then open Tabi's own page for confirming an email or choosing a new password, even for any email Firebase still sends.

If Resend is not set up or refuses an email, Tabi quietly falls back to Firebase's email, so nobody is left waiting.

**Sign-in by email link.** Firebase sends only 5 sign-in link emails a day on the free Spark plan, so the "Email link" option on the sign-in page is hidden unless you set `EMAIL_LINK_SIGNIN=true` or send your own emails through Resend. Password and Google sign-in are not limited this way.

**Styled emails without Resend.** Templates for Firebase's own emails are in [email-templates](email-templates/README.md). If your project will not let you edit them, that page has the request to send Firebase Support.

## Keeping costs at zero

- The Spark plan has daily free limits (50,000 database reads, 20,000 writes). If you hit them, Tabi stops saving until the next day; it never bills you.
- If you move to the Blaze plan, set a budget alert under Google Cloud console > Billing > **Budgets and alerts**.
- Restrict the browser API key: Google Cloud console > APIs and Services > **Credentials** > "Browser key (auto created by Firebase)".
  - Under **Application restrictions**, choose **Websites** and add `https://your-domain/*` and `https://<project-id>.firebaseapp.com/*`.
  - Under **API restrictions**, allow only Identity Toolkit API, Token Service API, Cloud Firestore API, Firebase Installations API and Firebase App Check API.
- Optional: turn on **App Check** with reCAPTCHA Enterprise, set `APPCHECK_SITE_KEY`, and enforce it for Firestore and Authentication once the metrics look healthy.

## Updating

```bash
git pull && npm ci
```

Publish the rules again if `firestore.rules` changed:

```bash
node --env-file=.env scripts/deploy-rules.mjs
```

Then run `docker compose up -d --build`, or let Vercel redeploy.

## Troubleshooting

**"Missing or insufficient permissions" or trips will not load.** The security rules are not published, or they're an old version. Publish `firestore.rules` again (step 2).

**"auth/unauthorized-domain" when signing in with Google.** Add your domain under Authentication > Settings > Authorized domains (step 4).

**"This sign-in method is not enabled".** Enable Email/Password or Google under Authentication > Sign-in method.

**"The query requires an index".** Run `npx firebase deploy --only firestore:indexes --project <project-id>`. Tabi's queries do not need custom indexes today, so this should only appear after a future update.

**`/config` says only admins can change settings.** Sign in with an address listed in `ADMIN_EMAILS`, exactly as written. Google accounts are verified automatically. With email and password, open the verification email Tabi sends when you create the account, then reload `/config` (it can resend the email).

**`/config` says saving needs the service account.** Set `FIREBASE_SERVICE_ACCOUNT` (the setup script does this), or set the plugin's environment variables instead.

**A blank page or "Tabi needs a Firebase project".** The `FIREBASE_*` variables are not reaching the server. Check `docker compose config` shows them, or that they are set in Vercel for the environment you deployed.

**Photos fail to upload with full-size storage on.** The R2 bucket needs a CORS rule that allows `GET` and `PUT` from your site's address and exposes the `ETag` header.

## The demo

"Try the demo" sits under the sign-in form and opens three example trips. They live only in the visitor's browser: there is no sign-in, nothing is saved to your Firebase project, and it all disappears when they leave. There is nothing to set up. To hide the button, set `DEMO_BUTTON=false`.

For a copy that is only the demo, with no sign-up, set `DEMO_MODE=true`.
