import type { ListDocumentsParams } from '../api/documents'
import type { SearchParams } from '../api/search'

/**
 * Centralized, typed TanStack Query keys so caches stay consistent and
 * invalidation targets exactly the right entries.
 */
export const queryKeys = {
  health: ['health'] as const,
  stats: ['stats'] as const,
  folders: ['folders'] as const,
  documents: {
    all: ['documents'] as const,
    list: (params: ListDocumentsParams) => ['documents', 'list', params] as const,
    detail: (id: string) => ['documents', 'detail', id] as const,
  },
  search: (params: SearchParams) => ['search', params] as const,
}
