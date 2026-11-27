# Tabi

A free, phone-first trip planner. Keep a shared pool of things you could do, add to it on the go (even offline), then drop ideas into days when you decide.

Vite + React + TypeScript, Tailwind, PWA, Firebase Auth + Firestore. MIT licensed. Free to run on Firebase's free plan and Vercel.

**Self-hosting in about 15 minutes:** create a Firebase project (Auth + Firestore), publish `firestore.rules`, put the Firebase config in `.env.local` (see `.env.example`), deploy to Vercel with the same variables. Optional pieces (Google Calendar and Drive, flight status, AI features, scheduled backups) are separate switches described below and each degrades to a friendly "not set up" message when missing. See CONTRIBUTING.md to help, and SECURITY.md to report a problem.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in values, see below
npm run dev
```

`npm run build` type-checks and builds to `dist/`.

## Firebase setup

1. Create a project at https://console.firebase.google.com.
2. **Authentication > Sign-in method**: enable **Google** and **Email/Password** (turn on the "Email link" option inside it if you want passwordless links too). Some mail apps open sign-in links before you do, which uses them up (`auth/invalid-action-code`), so email and password is the reliable option.
3. **Authentication > Settings > Authorized domains**: add `your-domain.com` (and the `*.vercel.app` domain if you use it). `localhost` is there by default.
4. **Firestore Database**: create a database (production mode, pick a region near you).
5. **Project settings > Your apps > Web app**: register an app and copy the config into `.env.local`:

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

These are public client identifiers, not secrets. Access is enforced by the security rules.

## Security rules

Rules live in `firestore.rules`. Only trip members can read or write a trip, its ideas and its stops. An invite doc (`invites/{code}`) lets someone holding a link add themselves, and only themselves, to `memberIds`.

```bash
npm i -g firebase-tools
firebase login
firebase use --add            # pick your project
firebase deploy --only firestore:rules
```

## Hosting (Vercel)

1. Push the repo to GitHub and import it at https://vercel.com/new. Vercel detects Vite, so the defaults (`npm run build`, output `dist`) are right.
2. Add the four `VITE_FIREBASE_*` variables under Project Settings > Environment Variables, then redeploy.
3. Add the domain `your-domain.com` in Vercel (Project > Settings > Domains) and create the DNS record it asks for, usually a `CNAME` for `tabi` pointing at `cname.vercel-dns.com`.
4. In Firebase Authentication > Settings > **Authorized domains**, add `your-domain.com` (and the `your-app.vercel.app` domain if you will use it). Without this, Google sign-in fails on the deployed site.
5. `vercel.json` rewrites every route to `index.html` (needed for `/join/...` and `/t/...` links) and leaves `/api/*` alone.
6. Deploy the Firestore rules separately (see above); Vercel does not do that.

`api/preview.ts` is a Vercel function that reads a pasted link's title and photo. It needs no keys, only answers same-origin requests from the app, and refuses private addresses. Vercel's free Hobby plan is for non-commercial use; if Tabi becomes a paid product, move to a paid plan or another host.

Firebase Hosting and Cloudflare Pages also work (`firebase.json` is included); the `/api` function is Vercel-specific, and without it pasted links just skip the preview.

## AI setup (free option)

The AI features run in one server function, `api/ai.ts`, and use whichever key you set:

- **`GEMINI_API_KEY`** (recommended, free): create a key at https://aistudio.google.com, add it in Vercel as an environment variable, redeploy. The free tier has daily request limits that Google changes from time to time, so check AI Studio for the current numbers. On the free tier Google may use prompts to improve its products, so it suits a personal or small-group site; use a paid key if that matters to you.
- **`OPENAI_API_KEY` + `OPENAI_BASE_URL` + `AI_MODEL`**: any OpenAI-compatible service with vision, such as Groq or OpenRouter free models, or a local Ollama.
- **`ANTHROPIC_API_KEY`**: Claude.

`AI_MODEL` overrides the default model, and `AI_PER_HOUR` caps requests per person (default 40). With no key, the AI screens say they are not set up and nothing else is affected.

## Security notes

- The `/api` functions (flight lookup, link preview, discover) require the signed-in user's Firebase ID token, checked against Google's public keys. They read the project id from `VITE_FIREBASE_PROJECT_ID` (or `FIREBASE_PROJECT_ID`) at runtime, so make sure it is set for the Production environment in Vercel.
- Firestore rules: only trip members can read or write a trip's data, and nobody can add themselves to a trip without the invite code.
- Response headers (`vercel.json`) block framing, MIME sniffing and downgrade to HTTP.
- The Firebase web API key is public by design. In Google Cloud console > APIs & Services > Credentials, restrict it to your site's referrers and keep Authorized domains in Firebase Auth to your own domain.

## Flights

Add flights on the Route tab (flight number plus departure date). Each shows route, local departure and arrival times, duration, terminal and gate, live status and delays, and a one-tap copy of the booking reference. They also appear on the day cards and in Today, and in the Google Calendar sync with reminders a day and three hours before departure.

Live status comes from AeroDataBox through the `/api/flight` function. Without it you can still enter flights by hand (the app knows the time zones of common airports), and live data starts flowing once it is switched on:

1. Sign up at https://rapidapi.com and open the AeroDataBox API. Subscribe to the free **Basic** plan (400 units a month; a lookup costs 2 units, and results are cached and only re-checked when it matters: daily far out, every 6 hours inside 3 days, hourly inside the last day).
2. Copy your RapidAPI key and add it in Vercel as `RAPIDAPI_KEY` (no `VITE_` prefix: it stays on the server). Redeploy.
3. Deploy the Firestore rules again (`firebase deploy --only firestore:rules`), because flights are stored in a new `flights` collection.

Local `npm run dev` does not serve `/api`, so live lookup only works on the deployed site (or with `vercel dev`).

## Google Calendar setup

One-time, in the Google Cloud project behind your Firebase project (https://console.cloud.google.com, same project id):

1. **APIs and Services > Library**: search for **Google Calendar API** and click **Enable**.
2. **Google Auth platform** (also called OAuth consent screen). **Branding**: app name Tabi, your support email. **Audience**: user type External, publishing status **Testing**, and under **Test users** add yourself and the people you travel with (only addresses that are real Google accounts are accepted). **Data Access**: **Add or remove scopes**, search for or paste `https://www.googleapis.com/auth/calendar.app.created`, tick it and save. This scope lets Tabi create and edit only calendars it made itself.
3. **Clients** (or **APIs and Services > Credentials > Create credentials > OAuth client ID**): create a client of type **Web application**. Authorized JavaScript origins: `https://your-domain.com` and `http://localhost:5173`. No redirect URI is needed. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`; it is not a secret, and you do not need the client secret).
4. In Vercel, add the environment variable `VITE_GOOGLE_CLIENT_ID` with that value (Production and Preview), then redeploy. It is read at build time, so a redeploy is required.

Each person syncs to their own Google account from Days, then Calendar and reminders. Google shows an "unverified app" warning for test users: choose Advanced, then continue. For a public launch Google may require app verification.

## Backups

Firestore's managed backups need a paid plan, so Tabi backs itself up with the Admin SDK, which works on the free plan.

How it runs:

1. A free external scheduler (cron-job.org) calls `/api/cron/backup` on Vercel every 2 hours. GitHub's own scheduler is best-effort and can start runs hours late, and Vercel's free cron only runs once a day, so neither is used. Only one scheduler is wired up, so runs are never doubled.
2. That route does not take the backup. It checks a secret, then asks GitHub to run `.github/workflows/backup.yml` (`workflow_dispatch`).
3. The workflow exports every Firestore document to JSON, refuses an implausibly small export, encrypts it with `age` to a public key (the runner can write a backup but cannot read one back), shreds the plaintext, and uploads it as an artifact.
3b. Photo images are the bulk of the database, so frequent backups leave them out (the documents are kept, and a restore merges them in without touching images already there). The daily run on Sundays and on the 1st of the month includes them.
4. Retention: runs 2-hourly are kept 3 days, the daily one (22:00 to 23:59 UTC, 6am to 8am Perth; the scheduler can run every 2 or 3 hours and still hits this window once) 30 days, and the first of the month 90 days, which is GitHub's maximum.
5. Email (optional, via Resend, to the addresses in `BACKUP_EMAIL_TO`): sent after every backup run, with row counts and the encrypted file attached (when under 5 MB), which gives you a copy outside GitHub. If the emails stop arriving, the backups have stopped.

Set up once:

1. **Encryption key.** Run `npm install` once, then `node scripts/make-backup-key.mjs`. It saves the private key to `tabi-backup-key.txt` (keep that in your password manager; it is the only way to read backups, and it is git-ignored) and prints a public key starting `age1`. Put only that public key in a GitHub secret named `BACKUP_AGE_PUBLIC_KEY`. Never put the private key in GitHub. (If you already use the `age` command line tool, `age-keygen -o tabi-backup-key.txt` makes an equivalent key; it is not an npm package.)
2. **Service account.** Firebase console > Project settings > Service accounts > Generate new private key. Save the whole JSON as the GitHub secret `FIREBASE_SERVICE_ACCOUNT`.
3. **GitHub token for dispatch.** GitHub > Settings > Developer settings > Fine-grained tokens. Limit it to this repository with Repository permissions > Actions: Read and write. Add it in Vercel as `BACKUP_DISPATCH_TOKEN`.
4. **Vercel env vars.** `CRON_SECRET` (any long random string), `BACKUP_DISPATCH_TOKEN`, and optionally `BACKUP_REPO` as `owner/repo` (defaults to the repo Vercel deployed from). Redeploy.
5. **Scheduler.** At https://cron-job.org create a job: URL `https://your-domain.com/api/cron/backup`, every 2 hours on even hours, request header `Authorization: Bearer YOUR_CRON_SECRET`, and turn on failure notifications. Then run the workflow once by hand from the Actions tab to check it goes green.
7. **More alerts (optional).** Secret `NTFY_TOPIC` (a long random word; subscribe to it in the free ntfy app) sends a phone push after the daily run and on failure. Secret `HEALTHCHECK_URL` (a free healthchecks.io check set to expect a ping every 3 hours) emails you if backups stop running at all. Every run also writes its row counts to the Actions run summary.
6. **Email (optional).** Create a Resend account, add and verify a sending domain there (it gives you DNS records to add), create an API key, and save it as the GitHub secret `RESEND_API_KEY`. Also add `BACKUP_EMAIL_TO` (comma-separated recipients) and `BACKUP_EMAIL_FROM` (for example `Tabi backups <backups@yourdomain.com>`). Until the domain is verified Resend will refuse to send. Without these the workflow skips the email.

Google Drive backup (per person, no server setup):

More > Drive backup saves the trip into the signed-in person's own Google Drive, in a folder "Tabi backups / <trip name>": every photo as an image file (named by date and category, with the caption and place in its description), the trip log as text, and the plan as one JSON file. It uses the `drive.file` scope, so Tabi only ever sees files it created, and Google does not require a security review for that scope. Each person connects their own Drive, so it scales to any number of users without anyone setting up repos or tokens.

Setup once for the site, in the same Google Cloud project as the calendar sync: enable the **Google Drive API**, then on the OAuth consent screen add the scope `.../auth/drive.file`. `VITE_GOOGLE_CLIENT_ID` is shared with the calendar sync. Backups run when the page is opened and shortly after photos are added, while Google's one-hour sign-in is active; after that tap Back up now.

Photo backup (offsite, daily, for the site owner):

Photos live in Firestore, so a second copy elsewhere protects against losing the project. Once a day the workflow copies every photo into a separate private GitHub repo as ordinary image files (full size, thumbnail and a small JSON with category, caption, time and place), adding only what is new. Photos deleted in the app stay in the backup repo.

1. Create an empty **private** repo, for example `tabi-photos`.
2. GitHub > Settings > Developer settings > Fine-grained tokens: limit it to that repo with Repository permissions > Contents: Read and write.
3. In the Tabi repo > Settings > Secrets and variables > Actions: add the secret `PHOTO_BACKUP_TOKEN` (the token) and the **variable** `PHOTO_BACKUP_REPO` (like `your-name/tabi-photos`).
4. Run the backup workflow by hand with "Also copy photos" ticked to check it.

The files are not encrypted, so keep that repo private. To restore photos into Firestore: `FIREBASE_SERVICE_ACCOUNT="$(cat service-account.json)" node scripts/restore-photos.mjs path/to/tabi-photos/data --yes`.

Restore (no extra tools needed):

```bash
npm install
node scripts/decrypt-backup.mjs tabi-backup-2026-11-01T1800Z.json.age tabi-backup-key.txt backup.json
FIREBASE_SERVICE_ACCOUNT="$(cat service-account.json)" node scripts/restore.mjs backup.json --yes
```

On Windows PowerShell set the variable first: `$env:FIREBASE_SERVICE_ACCOUNT = Get-Content service-account.json -Raw`, then run the last command without the prefix.

Restoring overwrites documents with the same path. It covers Firestore data only, not Firebase Auth accounts. GitHub pauses scheduled workflows on repos with no activity for 60 days, but this one is dispatched, so that does not apply.

## Photo storage (Cloudflare R2)

Without this, photos are shrunk and kept in Firestore. With it, the **original** of every photo is stored exactly as shot in an R2 bucket, and Tabi keeps a 2048 px viewing copy and a small thumbnail beside it. R2 charges for storage only (the first 10 GB a month is free, then about US$0.015 per GB a month) and nothing for downloads, so 30 GB costs about 30 cents a month.

**Formats.** JPG, PNG, WebP, GIF, AVIF, TIFF, HEIC and HEIF, and camera RAW (DNG, CR2, CR3, NEF, ARW, ORF, RW2, RAF, PEF and others). Originals are never re-encoded. The viewing copy of a RAW is the full-size JPEG the camera embedded in the file, turned upright using the RAW's own orientation; HEIC is converted in the browser (a 3 MB decoder that is downloaded only the first time a HEIC photo needs it).

**How uploads work.** The browser sends each photo straight to R2 using short-lived signed links from `/api/photos`, so file size is not limited by a serverless function. Files over 16 MB go up in 16 MB parts, several at once, and each part retries by itself with backoff. If the connection drops or the page is reloaded, pick the same files again and only the missing parts are sent. When the last byte arrives the server checks the stored size matches before the photo appears. Photos already in the trip are skipped, so picking a folder twice never makes duplicates. Uploads carry on while you move around the app, keep the screen awake on phones, and can be paused, resumed or cancelled. The Photos page also takes whole folders and drag and drop, and **From Google Drive** imports from your own Drive (read-only access, asked for only when you use it).

1. In Cloudflare, create an R2 bucket, then an API token with **Object Read and Write** for it (and a second one with admin rights for step 3, or use the dashboard).
2. Set these in Vercel (server side, never `VITE_`):

```
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
# optional: R2_MAX_FILE_MB (default 2048), R2_ENDPOINT (EU jurisdiction or a test server)
```

3. Check it and allow the app to upload. **No local setup is needed**: add the same four values as repository secrets in GitHub (Settings, Secrets and variables, Actions), then open Actions, **R2 bucket tools**, Run workflow.
   - Choose **check** and enter your site's address (for example `https://tabi.example.com`). It tests the keys, does a real write and delete, reports how much is stored, and asks the bucket the same question a browser asks before uploading. If something is wrong it says what and how to fix it.
   - If it reports that uploads would be refused, run it again with **setup**. That adds a CORS rule for your site and a rule that clears abandoned uploads after 3 days, and keeps every other rule already on the bucket. Tick the dry run box to see the plan first.
   - If your token is not allowed to change bucket settings, setup prints the exact CORS policy to paste into Cloudflare (the bucket, Settings, CORS Policy) instead.

   The same tool runs from a terminal with the four values in the environment or a `.env` file: `node scripts/r2.mjs check https://your-site`, `node scripts/r2.mjs setup https://your-site --dry-run`, `node scripts/r2.mjs size`.

The Photos page also shows how much the open trip has stored. Deleting a photo, or a whole trip, deletes its files from the bucket. The Firestore and photo backups cover photo records and old in-database photos; the R2 originals are their own copy, so turn on Cloudflare's bucket versioning or sync the bucket elsewhere if you want a second one.

## Using it

- Sign in, then create a trip from the trips screen.
- **Invite** (top right in a trip) gives a `/join/{code}` link. Your mate opens it, signs in, taps Join.
- **+ Add** is on every screen: title and city are the only required fields.
- **Ideas**: filter by city, category, priority, scheduled or not. "Add to day" schedules an idea.
- **Days**: one card per date. Drag the handle to reorder, tap an item to move it to another day or send it back to the pool, tick to mark done.
- **Route**: your stops with date ranges and accommodation. Days take their city from the stops (if stops overlap, the latest start wins, so Hakone 15 to 16 Nov overrides Tokyo for those days).
- **Today**: day X of N, today's plan, and unscheduled ideas for the current city. Before the trip it shows a countdown.

## Extras

All free and keyless, called straight from the browser:

- **Link preview** (Vercel function): paste a link into an idea and it fills the title and photo.
- **Place search** while adding an idea (Photon / OpenStreetMap) fills the address, coordinates and category.
- **Photos and coordinates** for ideas, looked up on Wikipedia once and saved on the idea. City photos on trip and stop cards.
- **Discover** (Ideas page and Route stops): grouped filters (sights, nature, food, nightlife, shopping, cars, onsen) plus a search box for anything specific. Highlights and photos come from Wikipedia; food, bars, shops and car spots come from OpenStreetMap, which has no photos or ratings.
- **Days** has a calendar view (month grid with each day's city, flights, hotel, weather and plans; drag ideas between days on desktop), a board and a list.
- **Auto-fill days** on the Days page: places unscheduled ideas into days with room, by city, priority and nearness.
- **Weather** per day (Open-Meteo): real forecast for the next 16 days, otherwise what it was like on the same dates last year.
- **Calendar and reminders** (Days page): writes the plan into your own Google Calendar, in a separate calendar called "Tabi: <trip>". Google does the reminders: a popup at 8am each day with the plan, 30 minutes before anything with a time, and for flights a day and three hours before. Sync again after changing the plan. See Google Calendar setup below.
- **Best order** (Days, on any day with 3 or more stops): reorders the day to cut backtracking, starting from your hotel, with a sketch of the new path and the distance saved. Timed stops keep their order, and stops without a location are left at the end. Distances are straight-line; **Open in Google Maps** gives real times by train, on foot or by car.
- **Getting around** (Route tab, and on the day cards): trips between cities and to and from the airport, with typical journey times and lines for common Japan routes, plus a Google Maps link with live train times. It also has a "good to know" list for trains. The built-in times are typical, not live.
- **Route** button per day opens Google Maps directions through that day's stops.
- **Near me** on Today sorts nearby ideas by distance.
- **Votes** (👍 / 👎) on ideas, with a "Both keen" badge when everyone in the trip agrees.
- **Share target**: on Android, with the app installed, share a place from Google Maps or Instagram to Tabi. On iPhone use an iOS Shortcut that opens `/t/{tripId}/ideas?add=1&title=...&maps=...&link=...`.
- **Map** tab: ideas, hotels and a day's route on an OpenFreeMap map, with filters by day, planned or pool.
- Map has **Satellite** (Esri World Imagery under the map's labels, needs signal, viewed areas are cached), a **3D** tilt for buildings, and a **Photos** layer showing geotagged photos as pins.
- **Photo bank**: shared photos in categories (or your own), grouped by day. Time, location and camera are read from each photo's EXIF; with no location it uses the place you pick, or where you are if the photo is fresh. Without photo storage set up, photos are stored shrunk in Firestore (no bucket needed, 20 at a time). With it (see Photo storage below), originals are kept whole in a Cloudflare R2 bucket, so a trip can hold tens of gigabytes of JPG, PNG, HEIC and RAW.
- **Trip over**: once the last day has passed, Today turns into a wrap-up: a random memory from your photos, the trip in numbers, light-hearted awards, the ideas you never got to, a back-home checklist, and "Where to next?" with destination ideas (places you have already been are left out). Starting the next trip carries the unfinished ideas across and gives a rough budget and a monthly saving figure based on what this trip cost.
- **Offline map** (More, Offline): downloads map tiles around your cities, hotels and pinned ideas so the map works with no signal.
- **Phrases** (More): Japanese phrasebook with show-to-staff and spoken playback. **日本語** on hotels and ideas shows the Japanese name and address for taxi drivers.
- **Money**: log spending in yen or AUD, split it between everyone, see who owes who, plus a yen converter using the Frankfurter rate (cached for offline).
- **Trip log**: a few lines, a mood and up to 3 photos per person per day, with the day's done places and spend. Photos are shrunk and stored in Firestore.
- **Recap**: your trip as a story (places, distance between stops, spend, photos, log) with a shareable image card. **Postcard** in the photo viewer turns any photo into a postcard with place, date and a stamp. **Replay trip** on the Map flies through the days in order.
- **Now and next** on Today: the next stop, how far it is, when to leave (with your location), directions and a one-tap done.
- **Car spotter**: log cars with a photo, place and a tally, mark rare finds, see who is winning.
- **Ask Tabi, Lens and receipt scan** (need one AI key in Vercel, see "AI setup" below): a copilot that knows your plan, the time and the weather (and adds ideas, schedules or moves them when you ask, straight away, with an Undo on each change); snap a menu or sign to read, translate and flag allergens; scan a receipt to fill in a spend. Without the key they say they are not set up.
- **Templates** when creating a trip (Tokyo, Kyoto and Osaka, car lovers' Japan) seed ideas, stays and days.
- **Read-only share link** (People page, organiser only): a snapshot of the days, places and flights anyone can open without signing in. Leave a trip, delete a trip (organiser) and delete your account from the app.
- **Little Japanese touches**: a daily omikuji (tap the logo seven times, or the button on Today), Japanese greetings, a 完 stamp when a day is done, falling sakura or maple leaves in season, and a few hidden things to type or tap.
- Tap a day to add to it: type a place or plan (with map suggestions) and it goes straight onto that day. Anyone in a trip can rename a person from the People page.
- **Tips and advice**: a shared, categorised place for the helpful stuff (train advice, Tabelog for reviews, eSIM links, anti-hangover drinks). Add your own categories and links, or start from a Japan pack. Ask Tabi can see the tip titles.
- **Packing**: a starter Japan checklist, ticked off per person.
- **Tomorrow** card on Today: tomorrow's plan, weather, transfers and flights, and a nudge to forward luggage when you change city.

Money, the trip log, packing and member names need the updated `firestore.rules` published.

Data comes from Wikipedia/Wikimedia (CC BY-SA), OpenStreetMap contributors (ODbL), Photon and Open-Meteo. The public Photon and Overpass servers are fair-use; if Tabi grows, self-host them or add caching.

## Install on iPhone

Open the deployed site in Safari, Share, **Add to Home Screen**. Email sign-in links open in Safari rather than the installed app, so sign in with Google (or sign in once in the browser tab first) before installing.

## Offline

Firestore persistent cache is on. Ideas added with no signal show up immediately and sync when you reconnect. Load the app once while online so the shell and your trip data are cached.

## Layout

```
src/
  auth.tsx        auth context (Google, email link)
  trip.tsx        realtime trip, ideas and stops
  lib/db.ts       all Firestore writes
  pages/          Trips, Join, TripLayout, Today, Ideas, Days, Route
  components/     IdeaForm, IdeaCard, ScheduledItem, pickers
firestore.rules
firebase.json
```

Dates are stored as `YYYY-MM-DD` strings and "today" is computed in the trip timezone, so nothing shifts when you cross zones.
