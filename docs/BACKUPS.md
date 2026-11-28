# Backups

Firestore's managed backups need a paid plan, so Tabi backs itself up with the Admin SDK, which works on the free plan.

The backup jobs run from a **private** GitHub repo of your own, never from a public copy of Tabi: they use your secrets, and anyone can read a public repo's run logs. Create an empty private repo (for example `tabi-ops`), copy the files from [`examples/workflows/`](../examples/workflows/) into its `.github/workflows/`, and add the secrets below there. The workflows fetch Tabi's scripts from the public repo, or from the repository variable `TABI_REPO` if you run your own fork. If that repo is private, also add a secret `TABI_REPO_TOKEN`: a fine-grained token with Repository permissions > Contents: Read on it.

How it runs:

1. A free external scheduler (cron-job.org) calls `/api/cron/backup` on your site every 2 hours. GitHub's own scheduler is best-effort and can start runs hours late, and Vercel's free cron only runs once a day, so neither is used. Only one scheduler is wired up, so runs are never doubled.
2. That route does not take the backup. It checks a secret, then asks GitHub to run `backup.yml` in your private repo (`workflow_dispatch`).
3. The workflow exports every Firestore document to JSON, refuses an implausibly small export, encrypts it with `age` to a public key (the runner can write a backup but cannot read one back), shreds the plaintext, and uploads it as an artifact.
3b. Photo images are the bulk of the database, so frequent backups leave them out (the documents are kept, and a restore merges them in without touching images already there). The daily run on Sundays and on the 1st of the month includes them.
4. Retention: runs 2-hourly are kept 3 days, the daily one (22:00 to 23:59 UTC, 6am to 8am Perth; the scheduler can run every 2 or 3 hours and still hits this window once) 30 days, and the first of the month 90 days, which is GitHub's maximum.
5. Email (optional, via Resend, to the addresses in `BACKUP_EMAIL_TO`): sent after every backup run, with row counts and the encrypted file attached (when under 5 MB), which gives you a copy outside GitHub. If the emails stop arriving, the backups have stopped.

Set up once:

1. **Encryption key.** Run `npm install` once, then `node scripts/make-backup-key.mjs`. It saves the private key to `tabi-backup-key.txt` (keep that in your password manager; it is the only way to read backups, and it is git-ignored) and prints a public key starting `age1`. Put only that public key in a GitHub secret named `BACKUP_AGE_PUBLIC_KEY`. Never put the private key in GitHub. (If you already use the `age` command line tool, `age-keygen -o tabi-backup-key.txt` makes an equivalent key; it is not an npm package.)
2. **Service account.** Firebase console > Project settings > Service accounts > Generate new private key (or reuse the one from `npm run setup`). Save the whole JSON as the GitHub secret `FIREBASE_SERVICE_ACCOUNT`.
3. **GitHub token for dispatch.** GitHub > Settings > Developer settings > Fine-grained tokens. Limit it to your private ops repo with Repository permissions > Actions: Read and write. Add it in Vercel as `BACKUP_DISPATCH_TOKEN`.
4. **Server environment variables** (Vercel or Docker). `CRON_SECRET` (any long random string), `BACKUP_DISPATCH_TOKEN`, and `BACKUP_REPO` as `owner/repo`, the private repo holding the workflow. Redeploy.
5. **Scheduler.** At https://cron-job.org create a job: URL `https://your-domain.com/api/cron/backup`, every 2 hours on even hours, request header `Authorization: Bearer YOUR_CRON_SECRET`, and turn on failure notifications. Then run the workflow once by hand from the Actions tab to check it goes green.
7. **More alerts (optional).** Secret `NTFY_TOPIC` (a long random word; subscribe to it in the free ntfy app) sends a phone push after the daily run and on failure. Secret `HEALTHCHECK_URL` (a free healthchecks.io check set to expect a ping every 3 hours) emails you if backups stop running at all. Every run also writes its row counts to the Actions run summary.
6. **Email (optional).** Create a Resend account, add and verify a sending domain there (it gives you DNS records to add), create an API key, and save it as the GitHub secret `RESEND_API_KEY`. Also add `BACKUP_EMAIL_TO` (comma-separated recipients) and `BACKUP_EMAIL_FROM` (for example `Tabi backups <backups@yourdomain.com>`). Until the domain is verified Resend will refuse to send. Without these the workflow skips the email.

Google Drive backup (per person, no server setup):

More > Drive backup saves the trip into the signed-in person's own Google Drive, in a folder "Tabi backups / <trip name>": every photo as an image file (named by date and category, with the caption and place in its description), the trip log as text, and the plan as one JSON file. It uses the `drive.file` scope, so Tabi only ever sees files it created, and Google does not require a security review for that scope. Each person connects their own Drive, so it scales to any number of users without anyone setting up repos or tokens.

Setup once for the site, in the same Google Cloud project as the calendar sync: enable the **Google Drive API**, then on the OAuth consent screen add the scope `.../auth/drive.file`. The OAuth client ID is shared with the calendar sync (set it on the plugins page, `/config`). Backups run when the page is opened and shortly after photos are added, while Google's one-hour sign-in is active; after that tap Back up now.

Photo backup (offsite, daily, for the site owner):

Photos live in Firestore, so a second copy elsewhere protects against losing the project. Once a day the workflow copies every photo into a separate private GitHub repo as ordinary image files (full size, thumbnail and a small JSON with category, caption, time and place), adding only what is new. Photos deleted in the app stay in the backup repo.

1. Create an empty **private** repo, for example `tabi-photos`.
2. GitHub > Settings > Developer settings > Fine-grained tokens: limit it to that repo with Repository permissions > Contents: Read and write.
3. In your private ops repo > Settings > Secrets and variables > Actions: add the secret `PHOTO_BACKUP_TOKEN` (the token) and the **variable** `PHOTO_BACKUP_REPO` (like `your-name/tabi-photos`).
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
