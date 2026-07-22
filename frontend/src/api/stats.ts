import { apiClient } from './client'
import type { StatsResponse } from './types'

export async function getStats(): Promise<StatsResponse> {
  const { data } = await apiClient.get<StatsResponse>('/api/stats')
  return data
}
