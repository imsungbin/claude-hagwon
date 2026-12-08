import { defineConfig } from 'vitest/config'
import { notesPlugin } from './src/notes/plugin.ts'

// Separate from vite.config.ts so unit tests don't boot the TanStack Start plugin.
// Engines are framework-free; tests run in Node.
export default defineConfig({
  // Note frontmatter and the exam guides' task lists, as in the app build.
  plugins: [notesPlugin()],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
