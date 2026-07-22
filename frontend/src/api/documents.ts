import { API_BASE_URL } from '../lib/env'
import { apiClient } from './client'
import type {
  AskDocumentResponse,
  DocumentDetail,
  DocumentList,
  DocumentSortBy,
  DocumentUpdate,
  DocumentUploadResponse,
  ProcessingStatus,
  SortOrder,
} from './types'

export interface ListDocumentsParams {
  page?: number
  page_size?: number
  folder_id?: string | null
  search?: string | null
  category?: string | null
  status?: ProcessingStatus | null
  favorite?: boolean | null
  sort_by?: DocumentSortBy
  sort_order?: SortOrder
}

function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}

export async function listDocuments(params: ListDocumentsParams): Promise<DocumentList> {
  const query = buildQuery({ ...params })
  const { data } = await apiClient.get<DocumentList>(`/api/documents${query}`)
  return data
}

export async function getDocument(id: string): Promise<DocumentDetail> {
  const { data } = await apiClient.get<DocumentDetail>(`/api/documents/${id}`)
  return data
}

export async function uploadDocuments(
  files: File[],
  folderId?: string | null,
): Promise<DocumentUploadResponse> {
  const formData = new FormData()
  for (const file of files) {
    formData.append('files', file)
  }
  if (folderId) {
    formData.append('folder_id', folderId)
  }
  const { data } = await apiClient.post<DocumentUploadResponse>(
    '/api/documents/upload',
    formData,
  )
  return data
}

/**
 * Upload a single file, reporting byte-upload progress. Uploading one file per
 * request lets the UI show true per-file progress and per-file results.
 */
export async function uploadDocument(
  file: File,
  folderId: string | null,
  onProgress?: (percent: number) => void,
): Promise<DocumentUploadResponse> {
  const formData = new FormData()
  formData.append('files', file)
  if (folderId) {
    formData.append('folder_id', folderId)
  }
  const { data } = await apiClient.post<DocumentUploadResponse>(
    '/api/documents/upload',
    formData,
    {
      onUploadProgress: (event) => {
        if (!onProgress) return
        const total = event.total ?? 0
        const percent = total > 0 ? Math.round((event.loaded / total) * 100) : 0
        onProgress(percent)
      },
    },
  )
  return data
}

export async function updateDocument(
  id: string,
  patch: DocumentUpdate,
): Promise<DocumentDetail> {
  const { data } = await apiClient.patch<DocumentDetail>(`/api/documents/${id}`, patch)
  return data
}

export async function deleteDocument(id: string): Promise<void> {
  await apiClient.delete(`/api/documents/${id}`)
}

export async function reprocessDocument(id: string): Promise<DocumentDetail> {
  const { data } = await apiClient.post<DocumentDetail>(`/api/documents/${id}/reprocess`)
  return data
}

/** Ask a question answered strictly from the given document's extracted text. */
export async function askDocument(id: string, question: string): Promise<AskDocumentResponse> {
  const { data } = await apiClient.post<AskDocumentResponse>(`/api/documents/${id}/ask`, {
    question,
  })
  return data
}

/** Absolute URL for downloading the original file (served by the backend). */
export function buildDownloadUrl(id: string): string {
  return `${API_BASE_URL}/api/documents/${id}/download`
}
