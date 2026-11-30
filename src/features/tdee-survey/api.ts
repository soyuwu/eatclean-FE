import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { clearMockTdeeResult, getMockTdeeBootstrap, submitMockTdeeSurvey } from './mock'
import type { TdeeBootstrapResponse, TdeeCalculationResult, TdeeSurveyInput } from './types'

export async function getTdeeBootstrap(signal?: AbortSignal): Promise<TdeeBootstrapResponse> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    return getMockTdeeBootstrap()
  }
  return apiRequest<TdeeBootstrapResponse>('/tdee/bootstrap', { signal })
}

export async function submitTdeeSurvey(input: TdeeSurveyInput): Promise<TdeeCalculationResult> {
  if (isMockEnabled()) {
    await mockDelay(260)
    return submitMockTdeeSurvey(input)
  }
  return apiRequest<TdeeCalculationResult>('/tdee/calculate', {
    method: 'POST',
    body: input,
  })
}

export async function resetTdeeSurveyResult(): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(120)
    clearMockTdeeResult()
    return
  }
  await apiRequest<void>('/tdee/reset', { method: 'POST' })
}
