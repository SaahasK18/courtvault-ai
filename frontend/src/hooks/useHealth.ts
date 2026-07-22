import { useQuery } from '@tanstack/react-query'

import { toApiError, type ApiError } from '../api/client'
import { fetchHealth } from '../api/health'
import type { HealthResponse } from '../api/types'
import { queryKeys } from '../lib/queryKeys'

async function queryFn(): Promise<HealthResponse> {
  try {
    return await fetchHealth()
  } catch (error) {
    throw toApiError(error)
  }
}

export function useHealth() {
  return useQuery<HealthResponse, ApiError>({
    queryKey: queryKeys.health,
    queryFn,
    refetchInterval: 30_000,
    retry: 1,
  })
}
