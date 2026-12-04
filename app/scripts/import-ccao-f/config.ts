/**
 * Pinned CCAO-F sources: repo, commit, licence, copyright holder (exactly as in the LICENSE file),
 * and the repo-relative files the importer reads. `fetch.ts` downloads exactly these files at the pinned commit.
 */
import type { QuestionSource } from '../../src/data/types.ts'

export type Slug = 'pre' | 'mkh' | 'jor' | 'chi' | 'ray' | 'fou' | 'ame' | 'evg'

export interface SourceConfig {
  slug: Slug
  /** owner/repo */
  name: string
  sha: string
  /** Commit date (committer), for SOURCES.md. */
  date: string
  license: QuestionSource['license']
  author: string
  /** Files read by the parser (the LICENSE is always fetched too). */
  files: string[]
}

export const SOURCES: SourceConfig[] = [
  {
    slug: 'pre',
    name: 'preporato/claude-certification-guide',
    sha: 'eab02948a33b5d15408486716f25d7d88d38d3cd',
    date: '2026-11-26',
    license: 'MIT',
    author: 'preporato.com',
    files: ['practice/ccao-f.json', 'ccao-f/guide.md'],
  },
  {
    slug: 'mkh',
    name: 'mkhalid1/claude-certification-study-notes',
    sha: '3315355a31d4828cada14a28390ba62b0ee4cac3',
    date: '2026-11-26',
    license: 'MIT',
    author: 'Claude Certification Study Notes contributors',
    files: [
      'docs/associate/01-task-definition-and-prompting.md',
      'docs/associate/02-output-evaluation-and-quality-control.md',
      'docs/associate/03-capability-model-and-context-selection.md',
      'docs/associate/04-workflow-design-and-integration.md',
      'docs/associate/05-configuration-and-knowledge-management.md',
      'docs/associate/06-responsible-use-data-protection-and-governance.md',
    ],
  },
  {
    slug: 'jor',
    name: 'JordiiSM/claude-certified-associate-practice-questions',
    sha: 'f42d441e5974a5d8860effdcff604984f9e5cb5e',
    date: '2026-11-30',
    license: 'CC-BY-4.0',
    author: 'CertifyDeck',
    files: ['README.md'],
  },
  {
    slug: 'chi',
    name: 'chitboon/ccao-f-field-guide',
    sha: '6cd7f3dd48570a5d6d435dd3b8eb6b520ef6618d',
    date: '2026-08-30',
    license: 'CC-BY-4.0',
    author: 'Chit Boon Lee',
    files: ['practice/mock-exam-60.md', 'practice/mock-exam-60-key.md', 'practice/frameworks.md', 'practice/sequencing.md'],
  },
  {
    slug: 'ray',
    name: 'raybeecham/claude-certified-associate-foundations',
    sha: 'fc48da4be28f3c985fdbf717c9cd3c1cfd854a94',
    date: '2026-08-03',
    license: 'MIT',
    author: 'Ray Beecham',
    files: ['practice-exams/practice-exam-03-blueprint-weighted.md', 'practice-exams/practice-exam-03-blueprint-weighted-answers.md'],
  },
  {
    slug: 'fou',
    name: 'foundersbr/anthropic-simulate-exame',
    sha: '91b8369ccc242674ced4184065b48834dd0b7f6d',
    date: '2026-11-29',
    license: 'MIT',
    author: 'keltec-max',
    files: ['assets/js/bank/ccao-f.js'],
  },
  {
    slug: 'ame',
    name: 'Amey-Thakur/CLAUDE-CERTIFICATIONS',
    sha: '8abca40db185a5ff68bec219d3dae4f087cc4823',
    date: '2026-11-30',
    license: 'MIT',
    author: 'Amey Thakur',
    files: [
      'associate-foundations/practice-questions.md',
      'associate-foundations/mock-exam-1.md',
      'associate-foundations/mock-exam-2.md',
      'associate-foundations/mock-exam-3.md',
    ],
  },
  {
    slug: 'evg',
    name: 'evggzzz/ccao-f-guide',
    sha: '8f6641dd91a696e501ab4a77ec384f5a30587d70',
    date: '2026-07-13',
    license: 'CC-BY-4.0',
    author: 'evggzzz',
    files: ['guide.md'],
  },
]

export function repoUrl(s: SourceConfig): string {
  return `https://github.com/${s.name}`
}
