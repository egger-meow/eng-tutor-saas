import { createContext, useContext } from 'react'
import type { WordLookupAuthMode } from '../../../lib/word-lookup'

export const WordLookupContext = createContext<WordLookupAuthMode>({ mode: 'sample' })

export function useWordLookupAuth(): WordLookupAuthMode {
  return useContext(WordLookupContext)
}
