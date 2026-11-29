// The emails Tabi sends for signing in. Plain, warm and short, in the same paper and ink as the app. Inline styles only,
// because mail apps strip stylesheets, and no images or tracking, so nothing loads from anywhere when it is opened.

export type AuthEmailKind = 'verify' | 'reset' | 'signin'

interface Copy {
  subject: string
  heading: string
  intro: string
  button: string
  after: string
}

const COPY: Record<AuthEmailKind, Copy> = {
  verify: {
    subject: 'Confirm your email for Tabi',
    heading: 'Confirm your email',
    intro: 'Thanks for joining Tabi. Please confirm this is your email address so we can keep your account safe and help you get back in if you ever forget your password.',
    button: 'Confirm my email',
    after: 'If you did not create a Tabi account, you can ignore this email and nothing will happen.',
  },
  reset: {
    subject: 'Reset your Tabi password',
    heading: 'Reset your password',
    intro: 'We received a request to reset the password for your Tabi account. Use the button below to choose a new one. The link works once and expires in an hour.',
    button: 'Choose a new password',
    after: 'If you did not ask for this, you can ignore this email. Your password stays the same.',
  },
  signin: {
    subject: 'Your Tabi sign-in link',
    heading: 'Sign in to Tabi',
    intro: 'Here is the sign-in link you asked for. It works once and expires in an hour, so please use it on the device where you requested it.',
    button: 'Sign in to Tabi',
    after: 'If you did not ask to sign in, you can ignore this email. Nobody can get in without this link.',
  },
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const C = { paper: '#f3efe7', card: '#fbf9f4', ink: '#1f1c18', muted: '#665e52', line: '#ddd5c7', accent: '#a83c26' }
const SERIF = "Georgia, 'Times New Roman', serif"
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

export function authEmail(kind: AuthEmailKind, link: string, opts: { appUrl: string; operator?: string; contact?: string }) {
  const c = COPY[kind]
  const site = opts.appUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')
  const sender = opts.operator || 'The Tabi team'
  const help = opts.contact ? ` Questions? Reply to this email or write to ${opts.contact}.` : ' Questions? Just reply to this email.'

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};">
<div style="display:none;max-height:0;overflow:hidden;">${esc(c.intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};">
<tr><td align="center" style="padding:40px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
    <tr><td style="padding:0 4px 24px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="width:40px;height:40px;background:${C.ink};border-radius:10px;text-align:center;vertical-align:middle;font-family:${SERIF};font-size:24px;line-height:40px;color:${C.paper};">旅</td>
        <td style="padding-left:12px;font-family:${SERIF};font-size:24px;color:${C.ink};">Tabi</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:20px;padding:36px 32px;">
      <h1 style="margin:0 0 16px;font-family:${SERIF};font-weight:400;font-size:30px;line-height:1.2;color:${C.ink};">${esc(c.heading)}</h1>
      <p style="margin:0 0 28px;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.ink};">${esc(c.intro)}</p>
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${C.ink};border-radius:999px;">
        <a href="${esc(link)}" style="display:inline-block;padding:14px 28px;font-family:${SANS};font-size:16px;font-weight:600;color:${C.paper};text-decoration:none;">${esc(c.button)}</a>
      </td></tr></table>
      <p style="margin:28px 0 8px;font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted};">If the button does not work, copy this link into your browser:</p>
      <p style="margin:0 0 24px;font-family:${SANS};font-size:13px;line-height:1.5;word-break:break-all;"><a href="${esc(link)}" style="color:${C.accent};">${esc(link)}</a></p>
      <p style="margin:0;font-family:${SANS};font-size:14px;line-height:1.6;color:${C.muted};">${esc(c.after)}</p>
    </td></tr>
    <tr><td style="padding:24px 4px 0;font-family:${SANS};font-size:13px;line-height:1.6;color:${C.muted};">
      Kind regards,<br>${esc(sender)}<br><br>
      You are receiving this because this address was entered at ${esc(site)}.${esc(help)}
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`

  const text = `${c.heading}

${c.intro}

${c.button}:
${link}

${c.after}

Kind regards,
${sender}

You are receiving this because this address was entered at ${site}.${help}
`
  return { subject: c.subject, html, text }
}
