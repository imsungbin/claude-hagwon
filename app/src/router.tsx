import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import { ErrorRecovery } from './components/ErrorRecovery'

export function getRouter() {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    // A screen that throws while rendering shows a calm recovery panel inside the site shell
    // (the root route has its own errorComponent for failures in the shell itself).
    defaultErrorComponent: ErrorRecovery,
  })

  return router
}
