# Security

Please report vulnerabilities privately by email (see the contact address on the site's Privacy page) rather than opening a public issue. Include steps to reproduce. You will get a reply within a few days.

Things worth knowing when reviewing:

- All data access is enforced by `firestore.rules`. The web API key is public by design.
- The `/api` functions verify a Firebase ID token and are same-origin only.
- Share links are read-only snapshots written by the trip organiser, readable by token only.
- Never commit service account JSON, age private keys or `.env` files.
