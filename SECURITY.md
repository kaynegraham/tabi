# Security

## Reporting a problem

Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability** ([direct link](https://github.com/kaynegraham/tabi/security/advisories/new)). If that is not possible, email hello@tabi.com.au. Please do not open a public issue.

Include what you found, how to reproduce it, and what someone could do with it. You will get a reply within a few days, and credit in the release notes if you would like it.

In scope: this repository and the hosted app at tabi.com.au. Please do not run automated scanners against tabi.com.au, access other people's data, or test denial of service.

## How Tabi is protected

- **Data access is decided by `firestore.rules`**, tested in `tests/firestore.rules.test.ts`. A trip is readable only by its members. Demo guests can read demo trips and cannot write anything. Writes are checked for shape and size.
- **The Firebase web config is public by design.** Restrict the browser key to your domains in Google Cloud and turn on App Check for a public site (see `docs/SELF_HOSTING.md`).
- **Plugin keys** saved on the `/config` page live in `settings/plugins`, which the rules keep away from every browser. Only the server reads them, with the service account.
- **The `/api` routes** verify a Firebase ID token, refuse anonymous demo guests, refuse cross-site requests for actions that change things, and rate limit per person. Paid plugins also have optional monthly limits per person.
- **Headers:** an enforced Content Security Policy, HSTS, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and `noindex` on trip, invite and share pages.
- **Secrets never go in the repo.** `.gitignore` covers env files and keys, a gitleaks pre-commit hook and CI job scan every change.

## Supported versions

Security fixes go into the latest release. Self-hosted copies should update regularly (`git pull`, then rebuild).
