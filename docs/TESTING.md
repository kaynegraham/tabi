# Release test checklist

There are three runs:
1. Every feature on the live site.
2. A fresh Docker install on a test Firebase project.
3. A backup.

Use a phone for the first run if you can, since that is how Tabi gets used.

Tick each item as it works. If something looks wrong, note the page and what you tapped.

## Run 1: features

**Sign in and trips**
- [ ] Create an account with email and password. The verification email arrives.
- [ ] The password box has a Show button, and a password shorter than 6 characters is refused.
- [ ] Sign out and sign in again, then try Google sign-in.
- [ ] Sign in with an emailed link, opening it on a second device. Tabi asks you to confirm your email.
- [ ] New trip: type "chi" in Where to? and press Enter, then add Japan. The name, dates, time zone and currencies fill in, and China is the main country.
- [ ] Short and long trips: a one-day trip and a long one (a month or more) both look right.
- [ ] New trip date checks: an end date before the start can't be picked, and Create stays greyed out with a reason.
- [ ] Edit the trip name, dates and destination. A name of only spaces can't be saved.

**Profiles**
- [ ] Account > Your profile: change your name, home city and travel style, then save.
- [ ] Tick Share on a detail, follow someone from a trip's People page, and check they can see that detail but not the others.
- [ ] Write a private note about someone. They cannot see it.

**Planning**
- [ ] Ideas:
  - Add, edit, vote, filter by city and category, and search.
  - A link that isn't a web address shows a message.
- [ ] Days:
  - Drag ideas into days and reorder them, and try auto-fill.
  - On a computer, the calendar uses the full width, with the month name above the weekdays.
- [ ] Today: the day count, what is next, nearby ideas, log a spend and "I am here" all work.
- [ ] Last train home: set it as 11:42pm, then try a nonsense time, which is refused with a message.
- [ ] Map: check the pins, stays and routes, switch between Paper or Ink, Street, Satellite and 3D, and download for offline.
- [ ] Light and dark: switch your phone's appearance, and use the moon button on the trips screen.
- [ ] Route:
  - Add a stop with a stay. A stay outside the trip dates can't be picked.
  - Add a flight. One that lands before it takes off is refused.
  - Transfers show in date order.
- [ ] Transport:
  - Add a train or bus.
  - An overnight one shows "Arrives the next day".
  - Scanning or pasting a ticket needs the AI plugin.

**Money and the rest**
- [ ] Money in a Japan trip: spend in yen and in your home currency, then check the converter, the budget and who owes who.
- [ ] Amounts:
  - "12,50" saves as 12.50.
  - "abc" is refused with a message.
  - Deleting a spend asks first.
- [ ] Budget and rate:
  - Set a budget, then type nonsense: it shows a message and keeps the old budget.
  - Set your own exchange rate.
- [ ] Money in a France trip shows euros. Change currencies from the Money page.
- [ ] Trip log, packing and tips:
  - Packing suggestions match the country.
  - The tips starter pack matches the country.
- [ ] Handy info shows the right country facts, and the Japan trip shows the Japan toolkit.
- [ ] Phrases appear for the Japan trip only. Show a phrase and play it.
- [ ] Photos: add photos with "Sort for me" and they land in the right categories. "Sort my photos" sorts the rest and leaves categories you picked by hand.
- [ ] Open a photo and play the slideshow. Full-size uploads only work if the photo plugin is on.
- [ ] People:
  - An invite link opens and joins on a second account.
  - Give someone a nickname, then leave a trip.
- [ ] Share a read-only link and open it signed out.
- [ ] Recap and itinerary: open the recap, and print the itinerary to PDF.
- [ ] On a computer, the sidebar is grouped into Plan, Money and memories, Know before you go, Helpers and Group. On a phone, the More page uses the same groups.

**Plugins (signed in as an admin)**
- [ ] Account > Plugins and settings opens, and non-admins are refused.
- [ ] Switch a plugin on with a key and press Test, then switch it off. The feature appears and disappears.
- [ ] Monthly limit:
  - Typing letters is refused.
  - A limit of 1 stops the second use with a clear message.

**Offline**
- [ ] Open a trip, turn on flight mode and reload. The trip still opens and the offline banner shows.
- [ ] Add an idea offline. It syncs when you reconnect.

**Demo (signed out)**
- [ ] "Try the demo" opens three example trips with the banner, and asks for no sign-in.
- [ ] Add an idea, vote and tick a packing item. It all works.
- [ ] Reload. You are back on the sign-in screen and the changes are gone.
- [ ] Nothing new appears in your Firebase console, under Authentication users or Firestore data.

**Search and sharing**
- [ ] Paste https://tabi.com.au into a chat app. The preview shows the Tabi image and description.
- [ ] https://tabi.com.au/sitemap.xml and /robots.txt both open.
- [ ] Vercel > Analytics shows page views after a few minutes of browsing.

## Run 2: Docker

Use a separate test Firebase project for this, never the live one. You need Docker and Node 24.12 or newer.

```bash
git clone https://github.com/kaynegraham/tabi.git && cd tabi && npm ci
```

```bash
npm run setup
```

```bash
docker compose up -d --build
```

- [ ] http://localhost:3000 opens, and `docker compose ps` shows the container as healthy.
- [ ] `curl -I http://localhost:3000/t/x/today` shows `Content-Security-Policy` and `X-Robots-Tag: noindex`.
- [ ] Sign up, create a trip and reload the page. The trip is still there.
- [ ] Open `/config` as the admin and save a plugin key.
- [ ] Put it behind your reverse proxy on a real domain with HTTPS, add the domain to Firebase Authorized domains, and repeat the sign-in.
- [ ] Run `docker compose down && docker compose up -d`. Everything is still there, because it all lives in Firebase.

## Run 3: backup

In your private ops repo (see [BACKUPS.md](BACKUPS.md)):

- [ ] Actions > **Firestore backup** > Run workflow. It goes green.
- [ ] The run summary shows row counts for `trips` and `trips/ideas`, and the export step names your live project.
- [ ] If you set up the email, it arrives with the encrypted file attached.

If all three runs pass, it is ready to go live.
