import { describe, expect, it } from 'vitest'
import { OFFICIAL_HOSTS, officialHref, refHost, refHref } from './refs'

describe('official links', () => {
  it("open a docs site's HTML page instead of its .md twin", () => {
    expect(refHref('https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons.md')).toBe(
      'https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons',
    )
    expect(refHref('https://code.claude.com/docs/en/skills.md#frontmatter')).toBe('https://code.claude.com/docs/en/skills#frontmatter')
    expect(refHref('https://www.anthropic.com/engineering/building-effective-agents')).toBe('https://www.anthropic.com/engineering/building-effective-agents')
    expect(refHref('https://support.claude.com/en/articles/x.md')).toBe('https://support.claude.com/en/articles/x.md')
    expect(refHref('not a url')).toBe('not a url')
  })

  it('show the host without www', () => {
    expect(refHost('https://www.anthropic.com/news')).toBe('anthropic.com')
    expect(refHost('https://code.claude.com/docs')).toBe('code.claude.com')
    expect(refHost('nope')).toBe('')
  })

  it('are rendered only for https URLs on an official host', () => {
    expect(officialHref('https://platform.claude.com/docs/en/x.md')).toBe('https://platform.claude.com/docs/en/x')
    expect(officialHref('https://www.anthropic.com/news')).toBe('https://www.anthropic.com/news')
    for (const bad of ['javascript:alert(1)', 'http://platform.claude.com/docs', 'https://example.com/a', 'https://platform.claude.com.evil.io/', 'https://user@platform.claude.com/', 'not a url', '', undefined])
      expect(officialHref(bad), String(bad)).toBeUndefined()
    expect(OFFICIAL_HOSTS.has('code.claude.com')).toBe(true)
    // The exam guides: those exact files, not their shared CDN host.
    const guide = 'https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946250/Claude_Certified_Architect_-_Foundations_Exam_Guide.pdf'
    expect(officialHref(guide)).toBe(guide)
    expect(officialHref(`${guide}#page=3`)).toBe(`${guide}#page=3`)
    expect(officialHref('https://cc.sj-cdn.net/instructor/someone-else/file.pdf')).toBeUndefined()
  })
})
