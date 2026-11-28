# Release test checklist

Two runs before going live: every feature on the current site, then a fresh Docker deploy. Use a phone for the first run if you can, since that is how Tabi gets used.

## Run 1: features

Tick each one as it works. Note anything odd with the page name and what you tapped.

**Sign in and trips**
- [ ] Create an account with email and password; the verification email arrives
- [ ] Sign out, sign in again; Google sign-in works
- [ ] New trip: pick a destination (try Japan, then France), dates, home currency; the time zone fills in by itself
- [ ] A one-day trip and a long trip (a month or more) both look right
- [ ] Edit the trip name, dates and destination

**Planning**
- [ ] Ideas: add, edit, vote, filter by city and category, search
- [ ] Days: drag ideas into days, reorder, auto-fill, the calendar view
- [ ] Today: day count, what is next, nearby ideas, log a spend, "I am here"
- [ ] Map: pins, stays, routes; switch Paper or Ink, Street, Satellite and 3D; offline download
- [ ] Light and dark: switch your phone's appearance, and use the moon button on the trips screen
- [ ] Route: add a stop with a stay, add a flight, transfers show in date order
- [ ] Transport: add a train or bus, scan or paste a ticket (needs the AI plugin)

**Money and the rest**
- [ ] Money in a Japan trip: spend in yen and in your home currency, converter, budget, who owes who
- [ ] Money in a France trip shows euros; change currencies from the Money page
- [ ] Trip log, packing (suggestions match the country), tips (starter pack matches the country)
- [ ] Handy info shows the right country facts; the Japan trip shows the Japan toolkit
- [ ] Phrases appear for the Japan trip only; show and play a phrase
- [ ] Photos: add photos, open one, slideshow; full-size uploads if the photo plugin is on
- [ ] People: invite link opens and joins on a second account; nickname someone; leave a trip
- [ ] Share a read-only link and open it signed out
- [ ] Recap and itinerary (print to PDF)

**Plugins (signed in as an admin)**
- [ ] Account > Plugins and settings opens; non-admins are refused
- [ ] Switch a plugin on with a key, press Test, then switch it off; the feature appears and disappears
- [ ] A monthly limit of 1 stops the second use with a clear message

**Offline**
- [ ] Open a trip, turn on flight mode, reload: the trip still opens and the offline banner shows
- [ ] Add an idea offline; it syncs when you reconnect

**Demo**
- [ ] "Try the demo" opens three example trips with the banner, with no sign-in
- [ ] Add an idea, vote, tick a packing item: it all works
- [ ] Reload: you are back on the sign-in screen and the changes are gone
- [ ] Nothing new appears in your Firebase console (Authentication users or Firestore data)

## Run 2: Docker

On the machine that will host it (any Linux box, NAS or Mac with Docker):

```bash
git clone -b golive https://github.com/kaynegraham/tabi.git tabi && cd tabi
```

```bash
npm ci && npm run setup
```

```bash
docker compose up -d --build
```

- [ ] http://localhost:3000 opens and `docker compose ps` shows the container as healthy
- [ ] `curl -I http://localhost:3000/t/x/today` shows `Content-Security-Policy` and `X-Robots-Tag: noindex`
- [ ] Sign in, create a trip, reload the page: it is still there
- [ ] Open `/config` as the admin and save a plugin key
- [ ] Put it behind your reverse proxy on a real domain with HTTPS, add the domain to Firebase Authorized domains, and repeat the sign-in
- [ ] `docker compose down && docker compose up -d`: everything is still there (it all lives in Firebase)

If both runs pass, it is ready to go live.
