# Contributing

Thanks for helping. Tabi is a small project, so the process is light.

## Run it locally with the Firebase emulators

You do not need a Firebase project to work on Tabi. The emulators run everything on your machine.

You need Node.js 24.12 or newer and Java 21 (for the Firestore emulator).

```bash
npm ci
```

Start the Auth and Firestore emulators in one terminal:

```bash
npm run dev:emulators
```

Fill them with the three example trips in a second terminal:

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run seed:demo -- --project demo-tabi
```

Run the app in a third terminal:

```bash
VITE_USE_EMULATORS=true FIREBASE_API_KEY=demo FIREBASE_PROJECT_ID=demo-tabi FIREBASE_AUTH_DOMAIN=demo-tabi.firebaseapp.com FIREBASE_APP_ID=demo npm run dev
```

Open http://localhost:5173. Add `DEMO_BUTTON=true` to that last command to get the "Try the demo" button, or `DEMO_MODE=true` for the read-only demo.

The `/api` routes (plugins, flights, AI) are served by the Node server, which `npm run dev` forwards to. To use them locally, build and start it in another terminal, pointing at the emulators:

```bash
npm run build && npm run build:server
```

```bash
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIREBASE_PROJECT_ID=demo-tabi ADMIN_EMAILS=you@example.com npm start
```

The emulator UI at http://localhost:4000 shows the data and lets you verify a test account's email (needed for `/config`).

## Checks

```bash
npm run lint && npm run typecheck && npm run knip && npm run build
```

```bash
npm run test:rules
```

`test:rules` starts its own emulator. Run it whenever you touch `firestore.rules`, and add a test for any new rule. CI runs all of these, plus a secret scan, on every pull request.

## Branches and pull requests

- Branch from `main` with a short name like `fix/money-rounding` or `pack/thailand`.
- Keep pull requests small and focused. Fill in the template.
- Commits: one line saying what changed, in plain English ("Money: round yen to whole numbers").

## Style

- Match the code around you. Small components, plain names.
- Comments only where something is not obvious from the code. No comments that restate what a line does.
- UI copy in plain, friendly English. No em dashes.
- Everything must work at phone width first, and for demo guests (who can read but never write).

## Adding a country (destination pack)

Country facts (currency, plugs, emergency numbers and so on) live in `src/destinations/countries.ts`; add a line there for any country. For richer extras, copy `src/destinations/jp/` to `src/destinations/<code>/`, fill in what you have (phrases, tips, packing, a toolkit section), and add it to `PACKS` in `src/destinations/index.ts`. Every field in `DestinationPack` (`src/destinations/types.ts`) is optional.

## Adding a plugin

Plugins are listed in `api/_lib/plugins.ts` (fields, setup steps) and read on the server with `plugin()` from `api/_lib/settings.ts`. The `/config` page builds itself from that list.

## Keep it free and private

Features should work on free tiers. Anything that needs a paid key must be a plugin that is off by default and shows a friendly "not switched on" state. No analytics or trackers.

By contributing you agree your work is released under the project's MIT licence.
