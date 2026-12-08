/**
 * Task ledgers and ref titles for the scripts that turn fact ids ("f2", "4.3:f2") into official pages
 * (apply-explanations.ts, add-own-questions.ts). A page's title comes from the task's concept note (`refs`), else
 * the ledger's `reading`, else scripts/notes/ref-titles.json. Titles are never invented.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { examPaths } from '../i18n/overlay.ts'
import { urlKey, type LedgerInfo } from './explanations.ts'

const NOTES = join(import.meta.dirname, '../notes')

/** urlKey -> title from scripts/notes/ref-titles.json. */
export function loadExtraTitles(): Map<string, string> {
  const file = join(NOTES, 'ref-titles.json')
  const raw = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>) : {}
  return new Map(Object.entries(raw).map(([u, t]) => [urlKey(u), t]))
}

/** A cached loader: the committed ledger of one task of the exam, with page titles. */
export function ledgerLoader(exam: string): (task: string) => LedgerInfo | undefined {
  const cache = new Map<string, LedgerInfo | undefined>()
  return (task) => {
    if (cache.has(task)) return cache.get(task)
    const f = join(NOTES, 'ledger', exam, `${task}.json`)
    let info: LedgerInfo | undefined
    if (existsSync(f)) {
      const d = JSON.parse(readFileSync(f, 'utf8')) as { facts?: { id: string; url?: string }[]; reading?: { url?: string; title?: string }[] }
      const titles = new Map<string, string>()
      const note = join(examPaths(exam).bank, 'notes', `${task}.ko.md`)
      if (existsSync(note)) {
        const fm = /^---\n([\s\S]*?)\n---/.exec(readFileSync(note, 'utf8'))?.[1] ?? ''
        for (const m of fm.matchAll(/-\s+url:\s*(\S+)\s*\n\s+title:\s*(.+)/g)) titles.set(urlKey(m[1]!), m[2]!.trim().replace(/^"(.*)"$/, '$1'))
      }
      for (const r of d.reading ?? []) if (r.url && r.title && !titles.has(urlKey(r.url))) titles.set(urlKey(r.url), r.title)
      info = { facts: new Map((d.facts ?? []).filter((x) => x.url).map((x) => [x.id, x.url!])), titles }
    }
    cache.set(task, info)
    return info
  }
}
