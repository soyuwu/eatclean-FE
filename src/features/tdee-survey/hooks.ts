import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getTdeeBootstrap, resetTdeeSurveyResult, submitTdeeSurvey } from './api'
import type { TdeeSurveyInput } from './types'

export const TDEE_QUERY_KEY = ['tdee', 'bootstrap'] as const

export function useTdeeBootstrap() {
  return useQuery({
    queryKey: TDEE_QUERY_KEY,
    queryFn: ({ signal }) => getTdeeBootstrap(signal),
  })
}

export function useSubmitTdeeSurvey() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TdeeSurveyInput) => submitTdeeSurvey(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: TDEE_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: ['account', 'overview'] })
      void queryClient.invalidateQueries({ queryKey: ['cart', 'customer-allergens'] })
    },
  })
}

export function useResetTdeeSurvey() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: resetTdeeSurveyResult,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: TDEE_QUERY_KEY })
    },
  })
}
