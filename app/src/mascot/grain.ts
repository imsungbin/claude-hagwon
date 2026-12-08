import { createContext } from 'react'

/** Id of the grain pattern for this instance (null: no grain at this size). */
export const GrainContext = createContext<string | null>(null)
