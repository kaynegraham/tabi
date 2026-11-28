# Full-size photo storage (Cloudflare R2)

Without this, photos are shrunk and kept in Firestore. With it, the **original** of every photo is stored exactly as shot in an R2 bucket, and Tabi keeps a 2048 px viewing copy and a small thumbnail beside it. R2 charges for storage only (the first 10 GB a month is free, then about US$0.015 per GB a month) and nothing for downloads, so 30 GB costs about 30 cents a month.

**Formats.** JPG, PNG, WebP, GIF, AVIF, TIFF, HEIC and HEIF, and camera RAW (DNG, CR2, CR3, NEF, ARW, ORF, RW2, RAF, PEF and others). Originals are never re-encoded. The viewing copy of a RAW is the full-size JPEG the camera embedded in the file, turned upright using the RAW's own orientation; HEIC is converted in the browser (a 3 MB decoder that is downloaded only the first time a HEIC photo needs it).

**How uploads work.** The browser sends each photo straight to R2 using short-lived signed links from `/api/photos`, so file size is not limited by a serverless function. Files over 16 MB go up in 16 MB parts, several at once, and each part retries by itself with backoff. If the connection drops or the page is reloaded, pick the same files again and only the missing parts are sent. When the last byte arrives the server checks the stored size matches before the photo appears. Photos already in the trip are skipped, so picking a folder twice never makes duplicates. Uploads carry on while you move around the app, keep the screen awake on phones, and can be paused, resumed or cancelled. The Photos page also takes whole folders and drag and drop, and **From Google Drive** imports from your own Drive (read-only access, asked for only when you use it).

1. In Cloudflare, create an R2 bucket, then an API token with **Object Read and Write** for it (and a second one with admin rights for step 3, or use the dashboard).
2. Add the values on the plugins page (`/config`, **Full-size photos and videos**). Or, if you prefer environment variables, set these on the server:

```
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
# optional: R2_MAX_FILE_MB (default 2048), R2_ENDPOINT (EU jurisdiction or a test server)
```

3. Check it and allow the app to upload. **No local setup is needed**: copy [`examples/workflows/r2-tools.yml`](../examples/workflows/r2-tools.yml) into a **private** repo of yours (`.github/workflows/`), add the same four values there as repository secrets (Settings, Secrets and variables, Actions), then open Actions, **R2 bucket tools**, Run workflow. Keep it out of a public repo, where the run logs are visible to anyone.
   - Choose **check** and enter your site's address (for example `https://tabi.example.com`). It tests the keys, does a real write and delete, reports how much is stored, and asks the bucket the same question a browser asks before uploading. If something is wrong it says what and how to fix it.
   - If it reports that uploads would be refused, run it again with **setup**. That adds a CORS rule for your site and a rule that clears abandoned uploads after 3 days, and keeps every other rule already on the bucket. Tick the dry run box to see the plan first.
   - If your token is not allowed to change bucket settings, setup prints the exact CORS policy to paste into Cloudflare (the bucket, Settings, CORS Policy) instead.

   The same tool runs from a terminal with the four values in the environment or a `.env` file: `node scripts/r2.mjs check https://your-site`, `node scripts/r2.mjs setup https://your-site --dry-run`, `node scripts/r2.mjs size`.

The Photos page also shows how much the open trip has stored. Deleting a photo, or a whole trip, deletes its files from the bucket. The Firestore and photo backups cover photo records and old in-database photos; the R2 originals are their own copy, so turn on Cloudflare's bucket versioning or sync the bucket elsewhere if you want a second one.
