import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { toApiError, type ApiError } from '../api/client'
import { searchDocuments, type SearchParams } from '../api/search'
import type { SearchResponse } from '../api/types'
import { queryKeys } from '../lib/queryKeys'

export function useSearch(params: SearchParams, enabled = true) {
  return useQuery<SearchResponse, ApiError>({
    queryKey: queryKeys.search(params),
    queryFn: async () => {
      try {
        return await searchDocuments(params)
      } catch (error) {
        throw toApiError(error)
      }
    },
    enabled: enabled && params.q.trim().length > 0,
    placeholderData: keepPreviousData,
  })
}
