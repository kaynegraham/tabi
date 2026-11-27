# Contributing

Thanks for helping. Tabi is a small project, so the process is light.

- **Run it:** `npm install`, copy `.env.example` to `.env.local`, fill in a Firebase project (README, "Firebase setup"), `npm run dev`.
- **Before a pull request:** `npx tsc -b && npm run build` must pass. If you touch `firestore.rules`, test the change against the Firestore emulator.
- **Style:** match the code around you. Small components, no comments that restate the code, plain language in the UI.
- **Keep it free to run:** features should work on free tiers and without a paid key where possible. Anything that needs a key (AI, flights) must degrade to a friendly "not set up" message.
- **Privacy first:** no analytics or trackers, and nothing leaves the person's trip without them choosing it.

Good first issues: more templates in `src/lib/templates.ts`, more phrases in `src/lib/phrases.ts`, more train hops in `src/lib/trains.ts`, translations of the UI.

By contributing you agree your work is released under the project's MIT licence.
