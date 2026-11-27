// Decrypts a backup made by the workflow. No age install needed.
//   node scripts/decrypt-backup.mjs backup.json.age tabi-backup-key.txt backup.json
// Writes to a file rather than stdout because PowerShell's > would re-encode the output.
import { readFileSync, writeFileSync } from 'node:fs'
import { Decrypter } from 'age-encryption'

const [encrypted, keyFile, out] = process.argv.slice(2)
if (!encrypted || !keyFile || !out) {
  console.error('Usage: node scripts/decrypt-backup.mjs <backup.age> <tabi-backup-key.txt> <output.json>')
  process.exit(1)
}

const identity = readFileSync(keyFile, 'utf8')
  .split(/\r?\n/)
  .find((l) => l.startsWith('AGE-SECRET-KEY-'))
if (!identity) {
  console.error('No AGE-SECRET-KEY line found in the key file.')
  process.exit(1)
}

const d = new Decrypter()
d.addIdentity(identity.trim())
writeFileSync(out, await d.decrypt(readFileSync(encrypted), 'text'))
console.log(`Decrypted to ${out}`)
