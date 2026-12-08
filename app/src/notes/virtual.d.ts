/** Provided by the concept-notes Vite plugin (notes/plugin.ts). */
declare module 'virtual:exam-tasks' {
  const tasks: Readonly<Record<string, readonly { id: string; domainId: string; title: string; statement: string }[]>>
  export default tasks
}
