/**
 * pnpm install hook: give typescript-eslint the TypeScript 6 JS API.
 *
 * The project compiles with TypeScript 7 (`typescript`, the native `tsc`), which ships no JS
 * compiler API. typescript-eslint parses .ts/.tsx through that API (`require('typescript')`)
 * and refuses to load on TS 7.0. Microsoft publishes the 6.0 API side by side as
 * `@typescript/typescript6`, so for typescript-eslint's own packages (and ts-api-utils, which
 * they use) the `typescript` peer becomes a private dependency on that package. Nothing else
 * changes: `tsc`, Vite and the rest of the app still get TypeScript 7.
 *
 * Remove this file once typescript-eslint supports a stable TypeScript 7 release.
 */
const TS6_API = 'npm:@typescript/typescript6@6.0.2'

const usesTsApi = (name) =>
  name === 'typescript-eslint' || name.startsWith('@typescript-eslint/') || name === 'ts-api-utils'

export const hooks = {
  readPackage(pkg) {
    if (usesTsApi(pkg.name) && pkg.peerDependencies?.typescript) {
      delete pkg.peerDependencies.typescript
      pkg.dependencies = { ...pkg.dependencies, typescript: TS6_API }
    }
    return pkg
  },
}
