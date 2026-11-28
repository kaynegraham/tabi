// Creates the key pair for encrypting backups. No age install needed.
//   node scripts/make-backup-key.mjs
// Saves the PRIVATE key to tabi-backup-key.txt (keep it in a password manager, never in GitHub)
// and prints the PUBLIC key, which is what goes in the BACKUP_AGE_PUBLIC_KEY secret.
import { existsSync, writeFileSync } from 'node:fs'
import { generateX25519Identity, identityToRecipient } from 'age-encryption'

const file = 'tabi-backup-key.txt'
if (existsSync(file)) {
  console.error(`${file} already exists. Move it somewhere safe first, so a key you may need is never overwritten.`)
  process.exit(1)
}

const identity = await generateX25519Identity()
const recipient = await identityToRecipient(identity)
writeFileSync(file, `# created: ${new Date().toISOString()}\n# public key: ${recipient}\n${identity}\n`, { flag: 'wx' })

console.log(`Private key saved to ${file}. Store it in your password manager, then delete or hide the file.\n`)
console.log('Put THIS in the GitHub secret BACKUP_AGE_PUBLIC_KEY (it is safe to share):\n')
console.log(recipient)
