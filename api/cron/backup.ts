import { createHash, timingSafeEqual } from 'node:crypto'

// Called by an external scheduler (cron-job.org). It takes no backup itself: it only asks GitHub to run
// the backup workflow, which has the tools and runs for as long as it needs.
const sha = (s: string) => createHash('sha256').update(s).digest()

async function dispatch(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return Response.json({ error: 'CRON_SECRET is not set' }, { status: 503 })

  // Hash both sides first: timingSafeEqual throws on a length mismatch, and throwing is itself a timing signal.
  const sent = request.headers.get('authorization') ?? ''
  if (!timingSafeEqual(sha(sent), sha(`Bearer ${secret}`))) return new Response('Unauthorized', { status: 401 })

  // A dedicated name on purpose: GITHUB_TOKEN gets set automatically in some environments and could be someone else's credential.
  const token = process.env.BACKUP_DISPATCH_TOKEN
  if (!token) return Response.json({ error: 'BACKUP_DISPATCH_TOKEN is not set' }, { status: 503 })

  // the private repo that holds the backup workflow; never the public app repo, whose run logs anyone can read
  const repo = process.env.BACKUP_REPO
  if (!repo) return Response.json({ error: 'BACKUP_REPO is not set' }, { status: 503 })
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/backup.yml/dispatches`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'tabi-backup-cron',
    },
    body: JSON.stringify({ ref: 'main' }),
  })

  // From the outside a backup that was never requested looks the same as one that failed, so say so loudly.
  if (res.status !== 204) {
    console.error('workflow_dispatch failed', res.status, await res.text())
    return Response.json({ error: 'dispatch failed', status: res.status }, { status: 502 })
  }
  return Response.json({ ok: true })
}

export const GET = dispatch
export const POST = dispatch
