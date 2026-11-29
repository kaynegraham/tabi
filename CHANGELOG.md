# Changelog

## 1.0.0 (2026-11-28)

The first public release.

- A calm new look: Washi (warm paper) by day and Sumi (ink) at night, following your phone's setting, with a kanji tab bar and a new 旅 icon.
- Shared ideas pool, day planning, Today view, map, route, money with any currency pair, trip log, photos, packing, tips and recap.
- Destination packs: country facts for about 60 countries, and a full Japan pack (phrases, Japanese address cards, quake feed, tax-free shopping, transport tips).
- Optional plugins switched on from `/config`: AI helper, live flight status, full-size photo storage (Cloudflare R2), Google Calendar and Drive, Discover. Keys are stored server side, with per-person monthly limits.
- A demo with three example trips that runs entirely in your browser: no sign-up, change anything, and it is gone when you leave.
- Runs on Vercel, or anywhere with Docker. Guided setup with `npm run setup`.
- Map styles: Paper or Ink to match the app, Street, Satellite and 3D.
- A sidebar grouped into sections, and a full-width calendar on desktop.
- New trips work out the name, dates, time zone and currencies from where you are going. A trip can cover several countries, picked from a searchable list.
- Profiles: a public card, plus details shared only with people you follow, and private notes about people.
- Photos sort themselves into categories on the device with a small image model. Nothing is uploaded to do it.
- Email links (confirm your email, reset your password) can open a Tabi page, and a self-hosted copy can send its sign-in emails through Resend.
- Input checks on every form: amounts like 12,50, trip and stay dates, flight times across time zones, web links and length limits that match the database rules.
- Security: rewritten Firestore rules with tests, enforced CSP, App Check support, secret scanning in CI.
- Accessibility: no axe violations on the main screens in light or dark; Lighthouse accessibility and SEO 100.
