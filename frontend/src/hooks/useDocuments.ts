import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { toApiError, type ApiError } from '../api/client'
import {
  askDocument,
  deleteDocument,
  getDocument,
  listDocuments,
  reprocessDocument,
  updateDocument,
  uploadDocuments,
  type ListDocumentsParams,
} from '../api/documents'
import type {
  AskDocumentResponse,
  DocumentDetail,
  DocumentList,
  DocumentUpdate,
  DocumentUploadResponse,
} from '../api/types'
import { queryKeys } from '../lib/queryKeys'

export function useDocuments(params: ListDocumentsParams, enabled = true) {
  return useQuery<DocumentList, ApiError>({
    queryKey: queryKeys.documents.list(params),
    queryFn: async () => {
      try {
        return await listDocuments(params)
      } catch (error) {
        throw toApiError(error)
      }
    },
    enabled,
    placeholderData: keepPreviousData,
  })
}

export function useDocument(id: string | null) {
  return useQuery<DocumentDetail, ApiError>({
    queryKey: queryKeys.documents.detail(id ?? '__none__'),
    queryFn: async () => {
      try {
        return await getDocument(id as string)
      } catch (error) {
        throw toApiError(error)
      }
    },
    enabled: Boolean(id),
    // Poll while the AI pipeline is still running so the viewer updates itself
    // once processing completes or fails.
    refetchInterval: (query) => {
      const status = query.state.data?.processing_status
      return status === 'pending' || status === 'processing' ? 4000 : false
    },
  })
}

/** Invalidate every cache a document mutation can affect (lists, stats, folders). */
function useInvalidateDocumentCaches() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all })
    void queryClient.invalidateQueries({ queryKey: queryKeys.stats })
    void queryClient.invalidateQueries({ queryKey: queryKeys.folders })
    void queryClient.invalidateQueries({ queryKey: ['search'] })
  }
}

export function useUploadDocuments() {
  const invalidate = useInvalidateDocumentCaches()
  return useMutation<
    DocumentUploadResponse,
    ApiError,
    { files: File[]; folderId?: string | null }
  >({
    mutationFn: async ({ files, folderId }) => {
      try {
        return await uploadDocuments(files, folderId)
      } catch (error) {
        throw toApiError(error)
      }
    },
    onSuccess: invalidate,
  })
}

export function useUpdateDocument() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateDocumentCaches()
  return useMutation<DocumentDetail, ApiError, { id: string; patch: DocumentUpdate }>({
    mutationFn: async ({ id, patch }) => {
      try {
        return await updateDocument(id, patch)
      } catch (error) {
        throw toApiError(error)
      }
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.documents.detail(data.id), data)
      invalidate()
    },
  })
}

export function useDeleteDocument() {
  const invalidate = useInvalidateDocumentCaches()
  return useMutation<void, ApiError, string>({
    mutationFn: async (id) => {
      try {
        await deleteDocument(id)
      } catch (error) {
        throw toApiError(error)
      }
    },
    onSuccess: invalidate,
  })
}

export function useAskDocument() {
  return useMutation<AskDocumentResponse, ApiError, { id: string; question: string }>({
    mutationFn: async ({ id, question }) => {
      try {
        return await askDocument(id, question)
      } catch (error) {
        throw toApiError(error)
      }
    },
  })
}

export function useReprocessDocument() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateDocumentCaches()
  return useMutation<DocumentDetail, ApiError, string>({
    mutationFn: async (id) => {
      try {
        return await reprocessDocument(id)
      } catch (error) {
        throw toApiError(error)
      }
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.documents.detail(data.id), data)
      invalidate()
    },
  })
}
