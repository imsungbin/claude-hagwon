import { useId, useState, type ChangeEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { EXAMS } from '../bank/exams'
import { ConfirmPanel } from '../components/ConfirmPanel'
import { Icon, type IconName } from '../components/Icon'
import { KeepTogether } from '../components/KeepTogether'
import { langName } from '../components/labels'
import type { ContentLocale } from '../data/types'
import { formatNumber, m } from '../i18n'
import { feel } from '../lib/feel'
import { MAX_BACKUP_CHARS, importProgress, resetAllProgress, type ImportResult } from '../settings/backup'
import { downloadBackup } from '../settings/download'
import { chooseExam, useExamSwitch } from '../settings/exam'
import {
  CONTENT_LOCALES,
  DAILY_GOAL_MAX,
  DAILY_GOAL_MIN,
  PRESET_IDS,
  THEME_SETTINGS,
  applyPreset,
  detectPreset,
  type PresetId,
  type Settings,
  type ThemeSetting,
} from '../settings/settings'
import { settingsStore, useSettings } from '../settings/store'

export const Route = createFileRoute('/settings')({
  head: () => ({ meta: [{ title: m.meta_settings() }] }),
  component: SettingsPage,
})

const presetLabel = (id: PresetId | 'custom') =>
  id === 'exam-like'
    ? m.settings_preset_exam_like()
    : id === 'all-ko'
      ? m.settings_preset_all_ko()
      : id === 'all-en'
        ? m.settings_preset_all_en()
        : m.settings_preset_custom()

const presetHint = (id: PresetId | 'custom') =>
  id === 'exam-like'
    ? m.settings_preset_exam_like_hint()
    : id === 'all-ko'
      ? m.settings_preset_all_ko_hint()
      : id === 'all-en'
        ? m.settings_preset_all_en_hint()
        : m.settings_preset_custom_hint()

const themeLabel = (t: ThemeSetting) =>
  t === 'system' ? m.settings_theme_system() : t === 'light' ? m.settings_theme_light() : m.settings_theme_dark()

const THEME_ICON: Record<ThemeSetting, IconName> = { system: 'contrast', light: 'sun', dark: 'moon' }

const importMessage = (r: ImportResult) =>
  r.ok
    ? m.settings_import_ok()
    : r.error === 'invalid-json'
      ? m.settings_import_error_json()
      : r.error === 'newer-version'
        ? m.settings_import_error_newer()
        : r.error === 'empty'
          ? m.settings_import_error_empty()
          : r.error === 'invalid-data'
            ? m.settings_import_error_invalid()
            : m.settings_import_error_format()

const SECTIONS = [
  ...(EXAMS.length > 1 ? [{ id: 'settings-cert', label: () => m.settings_cert_heading() }] : []),
  { id: 'settings-display', label: () => m.settings_display_heading() },
  { id: 'settings-content', label: () => m.settings_content_heading() },
  { id: 'settings-exam', label: () => m.settings_exam_heading() },
  { id: 'settings-study', label: () => m.settings_study_heading() },
  { id: 'settings-data', label: () => m.settings_data_heading() },
] as const

function SettingsPage() {
  const [s, update] = useSettings()
  const preset = detectPreset(s)
  const [status, setStatus] = useState<string>('')
  const [confirmReset, setConfirmReset] = useState(false)

  const onPreset = (id: PresetId) => settingsStore.set((cur) => applyPreset(cur, id))

  const onExport = () => {
    downloadBackup()
  }

  const onImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    // Refuse oversized files before reading them; unreadable files count as not-a-backup.
    if (file.size > MAX_BACKUP_CHARS * 4) return setStatus(importMessage({ ok: false, error: 'not-a-backup' }))
    let text: string
    try {
      text = await file.text()
    } catch {
      return setStatus(importMessage({ ok: false, error: 'not-a-backup' }))
    }
    setStatus(importMessage(importProgress(text)))
  }

  return (
    <div className="page page-settings">
      <header className="settings-head">
        <h1>{m.settings_title()}</h1>
        <p className="settings-autosave">
          <Icon name="check" size={16} />
          {m.settings_autosave()}
        </p>
      </header>

      <div className="settings-layout">
        <nav className="settings-toc" aria-label={m.settings_toc_label()}>
          <ul>
            {SECTIONS.map((sec) => (
              <li key={sec.id} data-exam-switch={sec.id === 'settings-cert' ? '' : undefined}>
                <a href={`#${sec.id}`}>{sec.label()}</a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="settings-sections">
          {EXAMS.length > 1 && <ExamChoice />}

          <section className="settings-group" id="settings-display" aria-labelledby="settings-display-h">
            <h2 id="settings-display-h">{m.settings_display_heading()}</h2>
            <fieldset className="settings-field" id="settings-ui">
              <legend>{m.settings_ui_heading()}</legend>
              <div className="segmented">
                {(['auto', 'ko', 'en'] as const).map((v) => (
                  <label key={v}>
                    <input type="radio" name="ui" value={v} checked={s.ui === v} onChange={() => update({ ui: v })} />
                    <span lang={v === 'auto' ? undefined : v}>{v === 'auto' ? m.settings_ui_auto() : v === 'ko' ? m.settings_ui_ko() : m.settings_ui_en()}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="settings-field" id="settings-theme">
              <legend>{m.settings_theme_heading()}</legend>
              <div className="segmented">
                {THEME_SETTINGS.map((t) => (
                  <label key={t}>
                    <input type="radio" name="theme" value={t} checked={s.theme === t} onChange={() => update({ theme: t })} />
                    <Icon name={THEME_ICON[t]} size={18} />
                    <span>{themeLabel(t)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          <section className="settings-group" id="settings-content" aria-labelledby="settings-content-h">
            <h2 id="settings-content-h">{m.settings_content_heading()}</h2>
            <fieldset className="settings-field">
              <legend>{m.settings_preset_label()}</legend>
              <div className="choice-list">
                {PRESET_IDS.map((id) => (
                  <label key={id} className="choice" data-preset={id}>
                    <input type="radio" name="preset" value={id} checked={preset === id} onChange={() => onPreset(id)} />
                    <span className="choice-text">
                      <span className="choice-title">{presetLabel(id)}</span>
                      <span className="choice-hint">{presetHint(id)}</span>
                    </span>
                  </label>
                ))}
                <label className="choice" data-preset="custom" data-disabled={preset !== 'custom' ? 'true' : undefined}>
                  <input type="radio" name="preset" value="custom" checked={preset === 'custom'} disabled={preset !== 'custom'} readOnly />
                  <span className="choice-text">
                    <span className="choice-title">{presetLabel('custom')}</span>
                    <span className="choice-hint">{presetHint('custom')}</span>
                  </span>
                </label>
              </div>
            </fieldset>
            <div className="settings-pair">
              <LocaleSelect id="settings-question" label={m.settings_question_label()} value={s.question} onChange={(question) => update({ question })} />
              <LocaleSelect
                id="settings-explanation"
                label={m.settings_explanation_label()}
                value={s.explanation}
                onChange={(explanation) => update({ explanation })}
              />
            </div>
            <p className="settings-note">
              <Icon name="info" size={16} />
              <span>{m.settings_fallback_note()}</span>
            </p>
          </section>

          <section className="settings-group" id="settings-exam" aria-labelledby="settings-exam-h">
            <h2 id="settings-exam-h">{m.settings_exam_heading()}</h2>
            <Toggle
              id="settings-exam-lock"
              checked={s.examQuestionsInEnglish}
              onChange={(examQuestionsInEnglish) => update({ examQuestionsInEnglish })}
              label={m.settings_exam_lock()}
              hint={m.settings_exam_lock_hint()}
            />
            <Toggle
              id="settings-shuffle"
              checked={s.shuffleOptions}
              onChange={(shuffleOptions) => update({ shuffleOptions })}
              label={m.settings_shuffle()}
              hint={m.settings_shuffle_hint()}
            />
          </section>

          <section className="settings-group" id="settings-study" aria-labelledby="settings-study-h">
            <h2 id="settings-study-h">{m.settings_study_heading()}</h2>
            <div className="settings-field settings-goal">
              <label htmlFor="settings-goal">{m.settings_goal_label()}</label>
              <input
                id="settings-goal"
                type="number"
                inputMode="numeric"
                min={DAILY_GOAL_MIN}
                max={DAILY_GOAL_MAX}
                value={s.dailyGoal}
                aria-describedby="settings-goal-hint"
                onChange={(e) => {
                  const n = Number(e.target.value)
                  if (Number.isFinite(n) && n >= DAILY_GOAL_MIN && n <= DAILY_GOAL_MAX) update({ dailyGoal: Math.round(n) })
                }}
              />
              <p id="settings-goal-hint" className="field-hint">
                {m.settings_goal_hint({ min: DAILY_GOAL_MIN, max: DAILY_GOAL_MAX })}
              </p>
            </div>
          </section>

          <section className="settings-group" id="settings-data" aria-labelledby="settings-data-h">
            <h2 id="settings-data-h">{m.settings_data_heading()}</h2>
            <p className="settings-lede">{m.settings_storage_note()}</p>
            <div className="data-actions">
              <button type="button" onClick={onExport}>
                <Icon name="download" size={18} />
                {m.settings_export()}
              </button>
              <label className="file-field button">
                <Icon name="upload" size={18} />
                <span>{m.settings_import_label()}</span>
                <input type="file" accept="application/json,.json" onChange={onImport} />
              </label>
              <button type="button" data-variant="danger" onClick={() => setConfirmReset(true)}>
                <Icon name="trash" size={18} />
                {m.settings_reset()}
              </button>
            </div>
            <p role="status" className="settings-status">
              {status}
            </p>
            {confirmReset && (
              <ConfirmPanel
                tone="danger"
                title={m.settings_reset_title()}
                description={m.settings_reset_desc()}
                confirmLabel={m.settings_reset_confirm()}
                onCancel={() => setConfirmReset(false)}
                onConfirm={() => {
                  resetAllProgress()
                  setConfirmReset(false)
                  setStatus(m.settings_reset_done())
                }}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

/**
 * The exam being prepared for, as a choice list with each exam's full name and format. Locked,
 * with the reason, while a mock exam is running (see settings/exam.ts).
 */
function ExamChoice() {
  const { code, lockedBy } = useExamSwitch()
  const noteId = useId()
  return (
    <section className="settings-group" id="settings-cert" aria-labelledby="settings-cert-h" data-exam-switch="">
      <h2 id="settings-cert-h">{m.settings_cert_heading()}</h2>
      <fieldset className="settings-field" disabled={!!lockedBy} aria-describedby={lockedBy ? noteId : undefined}>
        <legend>{m.settings_exam_choice_label()}</legend>
        <div className="choice-list">
          {EXAMS.map((e) => (
            <label key={e.code} className="choice" data-exam={e.code} data-disabled={lockedBy ? 'true' : undefined}>
              <input type="radio" name="exam" value={e.code} checked={code === e.code} onChange={() => chooseExam(e.code)} />
              <span className="choice-text">
                <span className="choice-title" lang="en">
                  {e.name}
                </span>
                <span className="choice-hint">
                  {m.settings_exam_choice_hint({ code: e.code, questions: formatNumber(e.questionCount), minutes: formatNumber(e.durationMinutes) })}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="settings-note">
        <Icon name="info" size={16} />
        <span>{m.settings_exam_choice_note()}</span>
      </p>
      {lockedBy && (
        <p className="settings-note" id={noteId}>
          <Icon name="clock" size={16} />
          <span>
            <KeepTogether text={m.exam_switch_locked_formal({ code: lockedBy.examCode })} keep={lockedBy.examCode} />
          </span>
        </p>
      )}
    </section>
  )
}

function LocaleSelect({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: ContentLocale
  onChange: (v: ContentLocale) => void
}) {
  return (
    <div className="select-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as Settings['question'])}>
        {CONTENT_LOCALES.map((l) => (
          <option key={l} value={l}>
            {langName(l)}
          </option>
        ))}
      </select>
    </div>
  )
}

function Toggle({
  id,
  checked,
  onChange,
  label,
  hint,
}: {
  id: string
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  hint: string
}) {
  return (
    <div className="toggle-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="checkbox"
        role="switch"
        // A native switch: iOS Safari (17.4+) ticks under the finger; elsewhere the cue buzzes.
        {...{ switch: '' }}
        checked={checked}
        aria-describedby={`${id}-hint`}
        onChange={(e) => {
          feel('toggle')
          onChange(e.target.checked)
        }}
      />
      <p id={`${id}-hint`} className="field-hint">
        {hint}
      </p>
    </div>
  )
}
