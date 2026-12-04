import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts so unit tests don't boot the TanStack Start plugin.
// Engines are framework-free; tests run in Node.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
