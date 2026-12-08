/**
 * Official documentation links (a question's `refs`, a note's `refs`). Pure.
 *
 * The docs sites serve every page twice: as HTML and, with `.md` appended, as raw Markdown for
 * tools. Notes cite the `.md` form (what the fact ledgers were checked against); a reader gets
 * the HTML page.
 */
const MARKDOWN_TWIN_HOSTS = new Set(['platform.claude.com', 'docs.claude.com', 'code.claude.com', 'modelcontextprotocol.io'])

/**
 * The hosts an official link may point to: Anthropic's and MCP's own sites. The one list for the
 * app (which renders nothing else) and the validators (scripts/validate-content.ts,
 * scripts/notes/validate-notes.ts).
 */
export const OFFICIAL_HOSTS: ReadonlySet<string> = new Set([
  'platform.claude.com',
  'docs.claude.com',
  'code.claude.com',
  'modelcontextprotocol.io',
  'support.claude.com',
  'academy.claude.com',
  'anthropic.com',
  'www.anthropic.com',
  'claude.com',
])

/**
 * Official documents served from a host that is not Anthropic's own (the exam guides sit on the
 * course platform's shared CDN, so that host as a whole is not trusted): these exact URLs only.
 */
export const OFFICIAL_DOCUMENTS: ReadonlySet<string> = new Set([
  'https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946250/Claude_Certified_Architect_-_Foundations_Exam_Guide.pdf',
  'https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946609/Claude_Certified_Associate_-_Foundations_Exam_Guide_Updated_Dec_7.pdf',
])

function parse(url: string): URL | undefined {
  try {
    return new URL(url)
  } catch {
    return undefined
  }
}

/** True for an https URL on an official host, or one of the official documents. */
export function isOfficialUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false
  const u = parse(url)
  if (!u || u.protocol !== 'https:' || u.username || u.password) return false
  return OFFICIAL_HOSTS.has(u.hostname) || OFFICIAL_DOCUMENTS.has(`${u.origin}${u.pathname}`)
}

/**
 * The address to open for an official link (`refHref`), or undefined when it is not official
 * (`isOfficialUrl`): such a link is not rendered at all.
 */
export function officialHref(url: unknown): string | undefined {
  return isOfficialUrl(url) ? refHref(url) : undefined
}

/** The address to open: the HTML page for a docs site's `.md` twin, else the URL as given. */
export function refHref(url: string): string {
  const u = parse(url)
  if (!u || !MARKDOWN_TWIN_HOSTS.has(u.hostname) || !u.pathname.endsWith('.md')) return url
  u.pathname = u.pathname.slice(0, -3)
  return u.toString()
}

/** The host to show beside a link ("platform.claude.com"), without "www.". */
export function refHost(url: string): string {
  return parse(url)?.hostname.replace(/^www\./, '') ?? ''
}
