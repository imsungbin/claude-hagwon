/**
 * The CCAO-F blueprint effective 2026-12-07 (official exam guide §5) and the v1.0 (2026-07) blueprint it replaced.
 * The guide names skills but does not number them; the n.m task ids below follow the guide's order and are ours (unofficial).
 */

export const DOMAINS_1207: Record<string, string> = {
  D1: 'Task Definition and Prompting',
  D2: 'Output Evaluation and Quality Control',
  D3: 'Capability, Model, and Context Selection',
  D4: 'Workflow Design and Integration',
  D5: 'Configuration and Knowledge Management',
  D6: 'Responsible Use, Data Protection, and Governance',
}

export const TASKS_1207: Record<string, string> = {
  '1.1': 'Prompt Construction',
  '1.2': 'Task Decomposition and Sequencing',
  '1.3': 'Prompt Diagnosis and Iteration',
  '2.1': 'Output Evaluation and Fitness for Purpose',
  '2.2': 'Hallucination Detection and Verification',
  '2.3': 'Review Depth and Escalation',
  '2.4': 'Output Adaptation and Format Selection',
  '3.1': 'Capability Selection',
  '3.2': 'Model and Effort Selection',
  '3.3': 'Context and Memory Management',
  '4.1': 'End-to-End Deliverable Workflows',
  '4.2': 'Delegation and Workflow Redesign',
  '4.3': 'Repeatable Workflow Design',
  '4.4': 'Capability Communication',
  '5.1': 'Project Configuration',
  '5.2': 'Connector and Knowledge Management',
  '5.3': 'Persistent-Instruction Design',
  '5.4': 'Configuration Lifecycle and Degradation',
  '6.1': 'Use-Case Appropriateness',
  '6.2': 'Data Protection in Practice',
  '6.3': 'Policy, Ethics, and Diligence',
}

/** v1.0 domains (seven), as named in the 2026-07 exam guide. */
export const DOMAINS_V10: Record<number, string> = {
  1: 'Prompting and Task Execution',
  2: 'Output Evaluation and Validation',
  3: 'Product and Model Selection',
  4: 'Workflow Integration and Solution Design',
  5: 'Configuration and Knowledge Management',
  6: 'Governance, Risk, and Responsible Use',
  7: 'Troubleshooting and Optimization',
}

/** Default 12/7 domain for a v1.0 domain (v1.0 D7 has no default: it splits into 1.3 / 5.4 / 4.3 / 3.2 by content). */
export const V10_TO_1207: Record<number, string | undefined> = { 1: 'D1', 2: 'D2', 3: 'D3', 4: 'D4', 5: 'D5', 6: 'D6', 7: undefined }

/** Map a 12/7 domain name (as written by a source) to its id. */
export function domainId1207(name: string): string | undefined {
  const n = name.trim().toLowerCase().replace(/\s*\(\d+%\)\s*$/, '')
  return Object.entries(DOMAINS_1207).find(([, v]) => v.toLowerCase() === n)?.[0]
}

/** Map a v1.0 domain name (as written by a source) to its number. */
export function domainNumV10(name: string): number | undefined {
  const n = name.trim().toLowerCase()
  const hit = Object.entries(DOMAINS_V10).find(([, v]) => v.toLowerCase() === n)
  return hit ? Number(hit[0]) : undefined
}

export function v10Label(n: number): string {
  return `D${n} ${DOMAINS_V10[n]}`
}
