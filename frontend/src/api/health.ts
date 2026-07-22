import { apiClient } from './client'
import type { HealthResponse } from './types'

export type { HealthResponse }

export async function fetchHealth(): Promise<HealthResponse> {
  const { data } = await apiClient.get<HealthResponse>('/api/health')
  return data
}
