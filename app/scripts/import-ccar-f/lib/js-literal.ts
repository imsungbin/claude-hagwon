/**
 * Minimal parser for JavaScript *literal* data (objects, arrays, strings, numbers,
 * booleans, null) as found in third-party HTML/JS question banks.
 *
 * Source files are untrusted, so we never evaluate them. This parser only accepts
 * literal syntax: comments, quoted/unquoted keys, '…' "…" and `…` strings (template
 * strings without ${} substitutions), trailing commas, numbers, true/false/null.
 * Anything else (identifiers, calls, spreads, expressions) is a parse error.
 */

export type JsValue = string | number | boolean | null | JsValue[] | { [key: string]: JsValue }

export class JsLiteralError extends Error {}

/**
 * Find `const NAME = <literal>` (or let/var) in `source` and parse the literal.
 * Returns undefined if no such declaration exists.
 */
export function extractLiteral(source: string, name: string): JsValue | undefined {
  const re = new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*`, 'g')
  const m = re.exec(source)
  if (!m) return undefined
  const p = new Parser(source, m.index + m[0].length)
  return p.parseValue()
}

class Parser {
  private s: string
  private i: number
  constructor(s: string, start: number) {
    this.s = s
    this.i = start
  }

  private fail(msg: string): never {
    const line = this.s.slice(0, this.i).split('\n').length
    throw new JsLiteralError(`${msg} at line ${line}: ${JSON.stringify(this.s.slice(this.i, this.i + 40))}`)
  }

  private skip(): void {
    for (;;) {
      const c = this.s[this.i]
      if (c === undefined) return
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === ' ' || c === '﻿') {
        this.i++
      } else if (c === '/' && this.s[this.i + 1] === '/') {
        const nl = this.s.indexOf('\n', this.i)
        this.i = nl === -1 ? this.s.length : nl + 1
      } else if (c === '/' && this.s[this.i + 1] === '*') {
        const end = this.s.indexOf('*/', this.i + 2)
        if (end === -1) this.fail('Unterminated comment')
        this.i = end + 2
      } else {
        return
      }
    }
  }

  parseValue(): JsValue {
    this.skip()
    const c = this.s[this.i]
    if (c === '{') return this.parseObject()
    if (c === '[') return this.parseArray()
    if (c === '"' || c === "'" || c === '`') return this.parseString()
    if (c === '-' || (c !== undefined && c >= '0' && c <= '9')) return this.parseNumber()
    const word = /^[A-Za-z_$][\w$]*/.exec(this.s.slice(this.i, this.i + 64))?.[0]
    if (word === 'true') { this.i += 4; return true }
    if (word === 'false') { this.i += 5; return false }
    if (word === 'null') { this.i += 4; return null }
    return this.fail('Unsupported (non-literal) syntax')
  }

  private parseObject(): { [key: string]: JsValue } {
    const out: { [key: string]: JsValue } = Object.create(null)
    this.i++ // {
    for (;;) {
      this.skip()
      if (this.s[this.i] === '}') { this.i++; return out }
      let key: string
      const c = this.s[this.i]
      if (c === '"' || c === "'") key = this.parseString()
      else if (c !== undefined && c >= '0' && c <= '9') key = String(this.parseNumber())
      else {
        const m = /^[A-Za-z_$][\w$]*/.exec(this.s.slice(this.i, this.i + 128))
        if (!m) this.fail('Expected object key')
        key = m[0]
        this.i += key.length
      }
      this.skip()
      if (this.s[this.i] !== ':') this.fail('Expected ":"')
      this.i++
      out[key] = this.parseValue()
      this.skip()
      if (this.s[this.i] === ',') { this.i++; continue }
      if (this.s[this.i] === '}') { this.i++; return out }
      this.fail('Expected "," or "}"')
    }
  }

  private parseArray(): JsValue[] {
    const out: JsValue[] = []
    this.i++ // [
    for (;;) {
      this.skip()
      if (this.s[this.i] === ']') { this.i++; return out }
      out.push(this.parseValue())
      this.skip()
      if (this.s[this.i] === ',') { this.i++; continue }
      if (this.s[this.i] === ']') { this.i++; return out }
      this.fail('Expected "," or "]"')
    }
  }

  private parseNumber(): number {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(this.s.slice(this.i, this.i + 64))
    if (!m) this.fail('Bad number')
    this.i += m[0].length
    return Number(m[0])
  }

  private parseString(): string {
    const q = this.s[this.i]
    this.i++
    let out = ''
    for (;;) {
      const c = this.s[this.i]
      if (c === undefined) this.fail('Unterminated string')
      if (c === q) { this.i++; return out }
      if (q === '`' && c === '$' && this.s[this.i + 1] === '{') this.fail('Template substitution not allowed')
      if (c === '\n' && q !== '`') this.fail('Newline in string')
      if (c === '\\') {
        const e = this.s[this.i + 1]
        this.i += 2
        switch (e) {
          case 'n': out += '\n'; break
          case 't': out += '\t'; break
          case 'r': out += '\r'; break
          case 'b': out += '\b'; break
          case 'f': out += '\f'; break
          case 'v': out += '\v'; break
          case '0': out += '\0'; break
          case '\n': break // line continuation
          case 'u': {
            if (this.s[this.i] === '{') {
              const end = this.s.indexOf('}', this.i)
              out += String.fromCodePoint(parseInt(this.s.slice(this.i + 1, end), 16))
              this.i = end + 1
            } else {
              out += String.fromCharCode(parseInt(this.s.slice(this.i, this.i + 4), 16))
              this.i += 4
            }
            break
          }
          case 'x':
            out += String.fromCharCode(parseInt(this.s.slice(this.i, this.i + 2), 16))
            this.i += 2
            break
          case undefined:
            return this.fail('Bad escape')
          default:
            out += e
        }
        continue
      }
      out += c
      this.i++
    }
  }
}
