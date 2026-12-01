# Sign-in email templates

Firebase sends the confirm-your-email, password reset and email-changed emails. These templates give them Tabi's look. They use inline styles, no images and no fixed links: only Firebase's placeholders (`%LINK%`, `%EMAIL%`, `%NEW_EMAIL%`, `%DISPLAY_NAME%`, `%APP_NAME%`).

| File | Firebase template | Subject |
| --- | --- | --- |
| `email-verification.html` | Email address verification | Confirm your email for %APP_NAME% |
| `password-reset.html` | Password reset | Reset your %APP_NAME% password |
| `email-address-change.html` | Email address change | Your %APP_NAME% sign-in email was changed |

Set the project's public-facing name (Authentication > Settings, or Project settings > Public-facing name) to "Tabi" so `%APP_NAME%` reads well.

## Your own project

1. Open Authentication > Templates.
2. For each template, press the pencil, paste the subject and the file's contents, and save.
3. Set **Customise action URL** to `https://your-domain/auth/action`. Links then open Tabi's own page for confirming an email or choosing a new password.

Some newer projects on the free Spark plan cannot edit these templates. The console answers `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`. In that case, ask Firebase Support to apply them; the request is below. The other option is sending the emails yourself through Resend (`RESEND_API_KEY`, see SELF_HOSTING.md), which needs no change in Firebase.

## Request to Firebase Support

Reply on your support case with the text below. Attach the three `.html` files as raw HTML, not screenshots or PDFs. Replace the project id, domain and Action URLs with your own.

> Hello,
>
> Thank you for the detailed reply. I would like to go with the support request. Details for project `tabi-prod-9570e`:
>
> **Email templates.** The complete standalone HTML for each is attached. The styles are inline, there are no images, and the only links are Firebase placeholders.
>
> 1. Template: Email Verification. Subject: `Confirm your email for %APP_NAME%`. File: `email-verification.html`.
> 2. Template: Password Reset. Subject: `Reset your %APP_NAME% password`. File: `password-reset.html`.
> 3. Template: Email Address Change. Subject: `Your %APP_NAME% sign-in email was changed`. File: `email-address-change.html`.
>
> The Multi-Factor Enrollment Notification can stay as it is, because the app does not use multi-factor sign-in.
>
> Business purpose: account emails for Tabi, a free trip planner for travelling with friends. The emails confirm a new account's address, let people reset a forgotten password, and warn the owner if their sign-in email is changed.
>
> Intended audience: people who create an account at https://tabi.com.au.
>
> **Custom Action URL**
>
> - Current Action URL: `https://tabi-prod-9570e.firebaseapp.com/__/auth/action`
> - Requested Action URL: `https://tabi.com.au/auth/action`
> - `tabi.com.au` is listed under Authorized Domains.
> - The handler is deployed and reachable at that exact URL. It reads `mode`, `oobCode`, `apiKey`, `continueUrl` and `lang`, and handles each mode:
>   - `resetPassword` with `verifyPasswordResetCode()` then `confirmPasswordReset()`
>   - `verifyEmail` and `verifyAndChangeEmail` with `applyActionCode()`
>   - `recoverEmail` with `checkActionCode()` then `applyActionCode()`
>   - `signIn` for email-link sign-in
>
>   Any other mode shows an error. An invalid or expired code shows a clear message asking for a new email.
>
> **Authorisation.** I authorise Firebase Support to submit these template changes and the Action URL change for internal review and, if approved, to apply them to project `tabi-prod-9570e`.
>
> Kind regards,
> Kayne Graham
