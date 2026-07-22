import { useQuery } from '@tanstack/react-query'

import { toApiError, type ApiError } from '../api/client'
import { getStats } from '../api/stats'
import type { StatsResponse } from '../api/types'
import { queryKeys } from '../lib/queryKeys'

export function useStats() {
  return useQuery<StatsResponse, ApiError>({
    queryKey: queryKeys.stats,
    queryFn: async () => {
      try {
        return await getStats()
      } catch (error) {
        throw toApiError(error)
      }
    },
  })
}
