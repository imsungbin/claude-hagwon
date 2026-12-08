import { expect, it } from 'vitest'
import en from '../../messages/en.json'
import ko from '../../messages/ko.json'

for (const [locale, messages] of Object.entries({ ko, en })) {
  it(`${locale} UI messages contain no em dash`, () => {
    for (const [key, value] of Object.entries(messages)) {
      // Plurals also contain messages inside their variant arrays and match objects.
      expect(JSON.stringify(value), `${locale}.${key}`).not.toContain('—')
    }
  })
}
