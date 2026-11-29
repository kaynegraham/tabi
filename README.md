# Tabi 旅

Tabi (旅, "journey" in Japanese) is a free, open source trip planner for travelling with friends. Everyone drops ideas into one shared pool while you plan, you drag them into days when the plan comes together, and on the trip itself the Today screen tells you what is next, how far it is and when the last train leaves. It works offline on your phone, which is where it matters.

It started as the planner for a Japan trip, so Japan gets the most extras (phrases, a toolkit, IC card and Shinkansen tips), but it works for a weekend away or two months across several countries.

**Try it:** [tabi.com.au](https://tabi.com.au) (free sign-up, or tap "Try the demo" to look around three example trips without an account).

## What it does

- **A shared ideas pool.** Anyone in the trip adds places, food and things to do. Vote keen or not keen, filter by city and category.
- **Days, when you are ready.** Drag ideas into a day, reorder them, auto-fill from what is nearby, and check for clashes with opening hours.
- **Today.** Day 5 of 10, what is next, travel time to it, weather, and the ideas you have not scheduled that are close by.
- **Map and route.** Ideas, stays and your path between them; flights, stays and transfers in date order.
- **Money.** Log spends in any currency, split them, and see who owes who in your home currency. A converter with live rates.
- **Trip log, photos and recap.** A few lines a day, a shared photo bank that sorts itself into food, cars, sights, people and more (on your phone, nothing is uploaded to do it), and a recap you can share at the end.
- **One country or several.** Pick where you are going and Tabi fills in the currency, time zone and trip name. Handy info covers each country: local time against home, sunrise and sunset, emergency numbers, plugs, driving side, tipping.
- **Profiles and following.** Your travel style is on your profile, and the details that help a group plan (food preferences, allergies, birthday, an emergency contact) are shared only with people you follow.
- **Destination packs.** Country-specific extras that switch on automatically. Japan is the first: phrases you can show or play, the Japanese address of your hotel for a taxi driver, a quake feed, tax-free shopping and more.
- **Optional plugins.** An AI helper (Ask Tabi, Lens to translate menus and signs, ticket and receipt reading), live flight status, full-size photo storage, Google Calendar and Drive. Each is switched on from a settings page.
- **Offline first.** Everything you have opened is kept on the phone. Changes made with no signal sync when you are back online.
- **Install it.** It is a PWA: on iPhone, Share then Add to Home Screen; on Android, Install app.

## Built with

React, TypeScript and Vite, Tailwind CSS, Firebase Authentication and Cloud Firestore (with offline persistence), MapLibre with OpenFreeMap tiles, and a small Node server (or Vercel functions) for the optional plugins. Map data © OpenStreetMap contributors.

## Run your own copy

Most people should just use [tabi.com.au](https://tabi.com.au). If you want your own private copy on your own Firebase project, it takes about fifteen minutes:

```bash
git clone https://github.com/kaynegraham/tabi.git && cd tabi && npm ci
```

```bash
npm run setup
```

```bash
docker compose up -d --build
```

The setup script walks you through the Firebase console and writes `.env`. Full steps, Vercel instructions and troubleshooting are in [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md).

## Docs

- [Self-hosting](docs/SELF_HOSTING.md): Docker, Vercel or plain Node, from zero
- [Putting Tabi on a domain](docs/REVERSE_PROXY.md): Nginx Proxy Manager, Caddy, nginx or Cloudflare Tunnel
- [Architecture](docs/ARCHITECTURE.md): data model, sharing, offline sync, demo mode, plugins and destination packs
- [Full-size photo storage](docs/PHOTO_STORAGE.md) and [backups](docs/BACKUPS.md)
- [Contributing](CONTRIBUTING.md), including running everything locally with the Firebase emulators
- [Security](SECURITY.md) and [third-party notices](NOTICE.md)

## Licence

MIT. See [LICENSE](LICENSE).

## Credits

Built for a trip with mates, then tidied up for anyone to use. Thanks to OpenStreetMap, OpenFreeMap, Open-Meteo, Wikipedia, Frankfurter and the other open data services Tabi leans on.
