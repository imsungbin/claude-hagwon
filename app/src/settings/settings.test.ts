import { describe, expect, it } from 'vitest'
import { decodeVersioned, readRaw, writeRaw, storageMode, __resetStorageForTests } from '../lib/storage'
import { pickText } from './pickText'
import {
  DEFAULT_SETTINGS,
  SETTINGS_VERSION,
  applyPreset,
  detectPreset,
  examQuestionLocale,
  migrateSettings,
  resolveUiLocale,
  sanitizeSettings,
} from './settings'

const spec = { version: SETTINGS_VERSION, migrate: migrateSettings, fallback: () => ({ ...DEFAULT_SETTINGS }) }

describe('pickText', () => {
  it('returns Korean when present', () => {
    expect(pickText({ en: 'Hi', ko: '안녕' }, 'ko')).toEqual({ text: '안녕', locale: 'ko', isFallback: false })
  })
  it('falls back to English when Korean is missing or blank', () => {
    expect(pickText({ en: 'Hi' }, 'ko')).toEqual({ text: 'Hi', locale: 'en', isFallback: true })
    expect(pickText({ en: 'Hi', ko: '  ' }, 'ko')).toEqual({ text: 'Hi', locale: 'en', isFallback: true })
  })
  it('English is never a fallback', () => {
    expect(pickText({ en: 'Hi', ko: '안녕' }, 'en')).toEqual({ text: 'Hi', locale: 'en', isFallback: false })
  })
})

describe('settings', () => {
  it('defaults to the exam-like preset', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ question: 'en', explanation: 'ko', examQuestionsInEnglish: true, ui: 'auto', shuffleOptions: true })
    expect(detectPreset(DEFAULT_SETTINGS)).toBe('exam-like')
    expect(detectPreset(applyPreset({ ...DEFAULT_SETTINGS }, 'all-ko'))).toBe('all-ko')
    expect(detectPreset({ question: 'ko', explanation: 'en' })).toBe('custom')
  })

  it('starts with sound off at full volume, and keeps the volume in 0–100', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ soundOn: false, soundVolume: 100 })
    expect(sanitizeSettings({ soundOn: true, soundVolume: 42.4 })).toMatchObject({ soundOn: true, soundVolume: 42 })
    expect(sanitizeSettings({ soundOn: 'yes', soundVolume: 400 })).toMatchObject({ soundOn: false, soundVolume: 100 })
    expect(sanitizeSettings({ soundVolume: -3 }).soundVolume).toBe(0)
    expect(sanitizeSettings({ soundVolume: Number.NaN }).soundVolume).toBe(100)
  })

  it('locks exam questions to English unless the user turns it off', () => {
    const ko = { ...DEFAULT_SETTINGS, question: 'ko' as const }
    expect(examQuestionLocale(ko)).toBe('en')
    expect(examQuestionLocale({ ...ko, examQuestionsInEnglish: false })).toBe('ko')
  })

  it('resolves the UI locale: saved → browser → ko', () => {
    expect(resolveUiLocale('en', ['ko-KR'])).toBe('en')
    expect(resolveUiLocale('auto', ['ko-KR', 'en'])).toBe('ko')
    expect(resolveUiLocale('auto', ['en-US', 'ko'])).toBe('en')
    expect(resolveUiLocale('auto', ['ja'])).toBe('en')
    expect(resolveUiLocale('auto', [])).toBe('ko')
    expect(resolveUiLocale('auto', undefined)).toBe('ko')
  })
})

describe('settings migration', () => {
  it('reads a current envelope, keeping an explicit shuffle choice', () => {
    const raw = JSON.stringify({ v: 2, data: { ...DEFAULT_SETTINGS, ui: 'en', dailyGoal: 20, shuffleOptions: false } })
    expect(decodeVersioned(raw, spec)).toMatchObject({ ui: 'en', dailyGoal: 20, shuffleOptions: false })
  })
  it('v1 → v2 moves shuffleOptions to the new default (on) and keeps the rest', () => {
    const raw = JSON.stringify({ v: 1, data: { ...DEFAULT_SETTINGS, explanation: 'en', shuffleOptions: false } })
    expect(decodeVersioned(raw, spec)).toEqual({ ...DEFAULT_SETTINGS, explanation: 'en', shuffleOptions: true })
  })
  it('migrates a legacy bare object (v0) and fills missing fields', () => {
    expect(decodeVersioned(JSON.stringify({ explanation: 'en' }), spec)).toEqual({ ...DEFAULT_SETTINGS, explanation: 'en' })
  })
  it('sanitizes invalid values and clamps the daily goal', () => {
    const raw = JSON.stringify({ v: 2, data: { ui: 'fr', question: 'de', shuffleOptions: 'yes', dailyGoal: 9999 } })
    expect(decodeVersioned(raw, spec)).toEqual({ ...DEFAULT_SETTINGS, dailyGoal: 100 })
  })
  it('falls back to defaults on corrupt JSON or data from a newer version', () => {
    expect(decodeVersioned('{not json', spec)).toEqual(DEFAULT_SETTINGS)
    expect(decodeVersioned(JSON.stringify({ v: 99, data: { ui: 'en' } }), spec)).toEqual(DEFAULT_SETTINGS)
    expect(decodeVersioned(null, spec)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('the exam being prepared for', () => {
  it('defaults to CCAR-F', () => {
    expect(DEFAULT_SETTINGS.exam).toBe('CCAR-F')
    expect(sanitizeSettings({}).exam).toBe('CCAR-F')
  })
  it('keeps a registered exam, in its canonical spelling', () => {
    expect(sanitizeSettings({ exam: 'CCAO-F' }).exam).toBe('CCAO-F')
    expect(sanitizeSettings({ exam: 'ccao-f' }).exam).toBe('CCAO-F')
  })
  it('falls back to the default for an unknown or malformed code', () => {
    for (const exam of ['CCDV-F', '', ' CCAO-F', 7, null, ['CCAO-F'], { code: 'CCAO-F' }]) expect(sanitizeSettings({ exam }).exam).toBe('CCAR-F')
  })
  it('needs no version bump: v2 data without it gets the default, and a choice survives every migration', () => {
    const current = JSON.stringify({ v: 2, data: { ...DEFAULT_SETTINGS, exam: undefined, dailyGoal: 15 } })
    expect(decodeVersioned(current, spec)).toEqual({ ...DEFAULT_SETTINGS, dailyGoal: 15 })
    expect(decodeVersioned(JSON.stringify({ v: 2, data: { ...DEFAULT_SETTINGS, exam: 'CCAO-F' } }), spec)).toMatchObject({ exam: 'CCAO-F' })
    expect(decodeVersioned(JSON.stringify({ v: 1, data: { ...DEFAULT_SETTINGS, exam: 'CCAO-F', shuffleOptions: false } }), spec)).toMatchObject({
      exam: 'CCAO-F',
      shuffleOptions: true,
    })
    expect(decodeVersioned(JSON.stringify({ exam: 'CCAO-F' }), spec)).toMatchObject({ exam: 'CCAO-F' })
    expect(decodeVersioned(JSON.stringify({ v: 2, data: { exam: 'NOPE-1' } }), spec)).toEqual(DEFAULT_SETTINGS)
  })
})

describe('storage without localStorage', () => {
  it('keeps working in memory', () => {
    __resetStorageForTests()
    expect(storageMode()).toBe('memory')
    expect(writeRaw('x', '1')).toBe(false)
    expect(readRaw('x')).toBe('1')
  })
})
