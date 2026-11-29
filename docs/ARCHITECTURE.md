# Architecture

Tabi is a React single-page app that talks straight to Cloud Firestore. A small server adds the optional plugins. The security rules, not the server, decide who can read and change what.

```mermaid
flowchart LR
  subgraph Phone["Browser or installed PWA"]
    UI["React app"] --> Cache[("Firestore offline cache<br/>IndexedDB")]
    SW["Service worker<br/>app shell, map tiles, env.js"]
  end
  Cache <-->|"sync when online"| FS[("Cloud Firestore<br/>guarded by firestore.rules")]
  UI -->|"sign in"| Auth["Firebase Auth"]
  UI -->|"/env.js, /api/*"| Server["Node server (Docker)<br/>or Vercel functions"]
  Server -->|"service account,<br/>settings and usage only"| FS
  Server --> Plugins["AI provider, AeroDataBox,<br/>Cloudflare R2"]
  UI --> Open["OpenFreeMap, Photon, Overpass,<br/>Wikipedia, Open-Meteo, Frankfurter"]
```

## Data model

| Path | What it holds | Who can read and write |
| --- | --- | --- |
| `trips/{tripId}` | name, dates, time zone, destination countries (`country` is the main one, `countries` all of them), currencies, `ownerId`, `memberIds`, `inviteCode` | members; anyone with the invite can add only themselves |
| `trips/{tripId}/ideas, stops, flights, trains, expenses, journal, photos, spots, packing, tips, phrases` | the trip's content | members (field and size limits on every write) |
| `trips/{tripId}/members/{uid}` | display name, nickname, shared location | members; your own entry, or only a nickname on someone else's |
| `invites/{code}` | maps an invite code to a trip | get by code only; created by the trip owner |
| `shares/{token}` | a read-only snapshot for a public share link | get by token only, no sign-in; written by the owner |
| `users/{uid}` | your name and email | only you |
| `settings/plugins` | plugin keys saved at `/config` | nobody in a browser; the server reads it with the service account |
| `settings/public` | reserved for non-secret flags | any signed-in user can read |
| `usage/{uid}` | monthly plugin use counters | nobody in a browser; the server only |

Anything not listed is denied.

## Sharing and members

Creating a trip writes the trip and its invite in one batch. The invite link (`/join/{code}`) looks up the trip id, then the joiner adds their own uid to `memberIds`, which the rules allow only when the invite matches the trip. Members can leave by removing themselves. Only the owner can delete the trip, which clears every subcollection first.

## Offline

Firestore runs with a persistent multi-tab cache, so every trip you have opened is on the device. Writes are fire and forget: they apply to the cache at once and sync when the connection returns. The service worker keeps the app shell, the runtime settings (`/env.js`), map tiles you have viewed or downloaded, and place photos. The Offline page downloads the map for the trip's area.

## Runtime settings

The browser reads its Firebase config and flags from `/env.js`, which the server builds from environment variables when it starts. One built image therefore works for every install, and changing a setting needs a restart, not a rebuild. In `npm run dev`, Vite serves the same file from `.env`.

## Demo mode

The demo never touches Firebase. "Try the demo" starts a second Firestore instance with an in-memory cache, for a project that does not exist (`demo-tabi`), and turns its network off before first use (`startDemo` in `src/store.ts`). It writes the example trips from `src/demo/seed.ts` into that memory and the app reads and writes there as a local guest, with no sign-in. Offline writes never settle, so `src/lib/writes.ts` settles them straight away in the demo. `apiFetch` refuses to call the server, and the plugins are switched off. Reloading or closing the tab throws it all away.

The rules refuse anonymous tokens entirely, and so do the `/api` routes, since Tabi never signs anyone in anonymously.

The button shows by default; `DEMO_BUTTON=false` hides it. `DEMO_MODE=true` makes a copy demo-only.

## Profiles

`profiles/{uid}` is the public card (name, home city, travel style), readable by anyone signed in. `profiles/{uid}/shared/details` holds only the details its owner chose to share, and the rules let someone read it only if the owner follows them (`users/{owner}/following/{viewer}` exists). The full copy, including unshared details, lives in `users/{uid}`, which only its owner can read, along with `following` and private `notes` about other people.

## Photo sorting

`src/lib/photoSort.ts` runs two small models in the browser with MediaPipe: EfficientNet-Lite0 (ImageNet classes) for what the scene is, and EfficientDet-Lite0 (COCO) to find people and vehicles. Their labels are mapped onto Tabi's photo categories. The runtime is served from `/mediapipe` and the models from `/models`, fetched only when photos are first sorted and then cached by the service worker. Photos keep `autoCategory` and `autoScore`; a category picked by hand sets `categoryByHand`, and the sorter leaves those alone.

## Plugins

`api/_lib/plugins.ts` lists each plugin's fields and setup steps. Values come from the `/config` page (stored in `settings/plugins`) or environment variables, with the page winning (`api/_lib/settings.ts`). Each plugin has an on/off switch, and paid ones have an optional monthly limit per person, counted atomically in `usage/{uid}`. The browser only learns which plugins are on, through `/env.js` and `GET /api/config`.

## Destination packs

A trip's destination country (or, for older trips, its time zone) picks a pack from `src/destinations/`. Every trip gets the basic country facts from `countries.ts`. A full pack, like Japan in `src/destinations/jp/`, can add Handy info sections, phrases, tips, packing lists, transport tips, a place card in the local script, a Today greeting and button, and AI hints. Trip navigation is built from one registry in `src/lib/nav.ts`, so packs and plugins add pages without editing the layout.

## Money

Each trip has a local and a home currency (`currency`, `homeCurrency`). Every expense stores its amount, its currency and the rate (local units per home unit) at the time, so totals stay correct when rates move. Live rates come from Frankfurter and are cached per pair for offline use.

## Possible future work

Data access goes through `src/lib/db.ts` and the trip context in `src/trip.tsx`. A different backend (for example Supabase with an offline sync layer) could be added behind those two files if there is demand.
