import { describe, expect, it } from 'vitest'
import { examTasks } from '../bank/tasks'
import { NOTE_HEADINGS, NOTE_LOCALES } from './format'
import { findNote, loadNoteFiles, readNote } from './load'

for (const exam of ['CCAR-F', 'CCAO-F']) {
  describe(`${exam} note locale selection`, () => {
    it.each(examTasks(exam))('$id loads either language without falling back', async (task) => {
      const files = await loadNoteFiles(exam, task.id)
      expect(files).toBeDefined()
      for (const locale of NOTE_LOCALES) {
        const entry = findNote(exam, task.id, locale)
        expect(entry).toMatchObject({ locale, isFallback: false, note: { exam, task: task.id, locale } })
        const picked = readNote(files!, locale)!
        expect(picked).toMatchObject({ locale, isFallback: false })
        expect(picked.note.meta.title).toBe(entry!.note.title)
        const sections = picked.note.sections
        expect(sections.map((s) => s.titleText)).toEqual(NOTE_HEADINGS[locale].slice(0, sections.length))
        expect(sections.map((s) => s.kind)).toEqual(['asks', 'concepts', 'traps', 'guide-diff'].slice(0, sections.length))
        expect(JSON.stringify(picked.note)).not.toMatch(/\{(?:\d+\.\d+:)?f\d/)
      }
    })
  })
}

it('retains marked fallbacks only when the requested file is actually missing', async () => {
  const files = (await loadNoteFiles('CCAR-F', '1.1'))!
  expect(readNote({ ko: files.ko }, 'en')).toMatchObject({ locale: 'ko', isFallback: true })
  expect(readNote({ en: files.en }, 'ko')).toMatchObject({ locale: 'en', isFallback: true })
  expect(readNote({}, 'en')).toBeUndefined()
  expect(findNote('CCAR-F', '99.99', 'en')).toBeUndefined()
  expect(await loadNoteFiles('unknown', '1.1')).toBeUndefined()
})
