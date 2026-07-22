import { apiClient } from './client'
import type { ProcessingStatus, SearchResponse } from './types'

export interface SearchParams {
  q: string
  page?: number
  page_size?: number
  folder_id?: string | null
  category?: string | null
  status?: ProcessingStatus | null
  favorite?: boolean | null
}

export async function searchDocuments(params: SearchParams): Promise<SearchResponse> {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const { data } = await apiClient.get<SearchResponse>(`/api/search?${search.toString()}`)
  return data
}
