/**
 * Download the pinned CCAO-F source files (see config.ts) as plain data.
 *
 *   node app/scripts/import-ccao-f/fetch.ts --dest <dir>
 *
 * Writes <dir>/<slug>/<repo-relative path>. Nothing downloaded is executed. Use a fresh, empty directory
 * outside the repo (e.g. a scratch dir), then run main.ts --src <dir>.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { SOURCES } from './config.ts'

const { values } = parseArgs({ options: { dest: { type: 'string' } } })
if (!values.dest) {
  console.error('--dest <dir> is required')
  process.exit(2)
}
const DEST = resolve(values.dest)

for (const s of SOURCES) {
  for (const f of ['LICENSE', ...s.files]) {
    const url = `https://raw.githubusercontent.com/${s.name}/${s.sha}/${f.split('/').map(encodeURIComponent).join('/')}`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
    const out = join(DEST, s.slug, f)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, Buffer.from(await res.arrayBuffer()))
    console.log(`${s.slug} ${f}`)
  }
}
