import { createContext } from 'react'
import type { SubmissionResult } from '../../../lib/student-material-api'

export const SubmissionResultsContext = createContext<SubmissionResult['results']>([])

export const FlaggedQuestionsContext = createContext<string[]>([])

export type ResultFilterMode = 'all' | 'incorrect' | 'unanswered' | 'open_review'

export const ResultFilterContext = createContext<ResultFilterMode>('all')
