# Changelog

## 1.0.0 (unreleased)

The first public release.

- Shared ideas pool, day planning, Today view, map, route, money with any currency pair, trip log, photos, packing, tips and recap.
- Destination packs: country facts for about 60 countries, and a full Japan pack (phrases, Japanese address cards, quake feed, tax-free shopping, transport tips).
- Optional plugins switched on from `/config`: AI helper, live flight status, full-size photo storage (Cloudflare R2), Google Calendar and Drive, Discover. Keys are stored server side, with per-person monthly limits.
- A read-only demo with three example trips.
- Runs on Vercel, or anywhere with Docker. Guided setup with `npm run setup`.
- Security: rewritten Firestore rules with tests, enforced CSP, App Check support, secret scanning in CI.
