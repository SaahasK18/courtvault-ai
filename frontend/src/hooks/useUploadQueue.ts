import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

import { toApiError } from '../api/client'
import { uploadDocument } from '../api/documents'
import { queryKeys } from '../lib/queryKeys'

export type UploadItemStatus =
  | 'queued'
  | 'uploading'
  | 'processing'
  | 'success'
  | 'duplicate'
  | 'error'

export interface UploadItem {
  id: string
  file: File
  status: UploadItemStatus
  progress: number
  message?: string
  documentId?: string
  duplicateOf?: string
}

export interface UploadSummary {
  created: number
  duplicate: number
  error: number
}

const CONCURRENCY = 2

/**
 * Manages a queue of single-file uploads with per-file progress and results.
 *
 * Uploads run concurrently (bounded) and off the render path, so the rest of
 * the app stays responsive. Caches are invalidated once the batch settles.
 */
export function useUploadQueue() {
  const queryClient = useQueryClient()
  const [items, setItems] = useState<UploadItem[]>([])
  const [isActive, setIsActive] = useState(false)
  const runIdRef = useRef(0)

  const patchItem = useCallback((id: string, patch: Partial<UploadItem>) => {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    )
  }, [])

  const reset = useCallback(() => {
    runIdRef.current += 1
    setItems([])
    setIsActive(false)
  }, [])

  const start = useCallback(
    async (files: File[], folderId: string | null): Promise<UploadSummary> => {
      const runId = ++runIdRef.current
      const queue: UploadItem[] = files.map((file) => ({
        id: crypto.randomUUID(),
        file,
        status: 'queued',
        progress: 0,
      }))
      setItems(queue)
      setIsActive(true)

      const summary: UploadSummary = { created: 0, duplicate: 0, error: 0 }
      let cursor = 0

      const worker = async () => {
        while (cursor < queue.length) {
          if (runId !== runIdRef.current) return
          const item = queue[cursor++]
          patchItem(item.id, { status: 'uploading', progress: 0 })
          try {
            const response = await uploadDocument(item.file, folderId, (percent) => {
              if (runId !== runIdRef.current) return
              patchItem(item.id, {
                progress: percent,
                status: percent >= 100 ? 'processing' : 'uploading',
              })
            })
            const result = response.results[0]
            if (!result) {
              summary.error += 1
              patchItem(item.id, { status: 'error', message: 'No result returned' })
            } else if (result.status === 'created') {
              summary.created += 1
              patchItem(item.id, {
                status: 'success',
                progress: 100,
                documentId: result.document?.id,
              })
            } else if (result.status === 'duplicate') {
              summary.duplicate += 1
              patchItem(item.id, {
                status: 'duplicate',
                progress: 100,
                duplicateOf: result.duplicate_of ?? undefined,
                message: 'Already in your vault',
              })
            } else {
              summary.error += 1
              patchItem(item.id, {
                status: 'error',
                progress: 100,
                message: result.error ?? 'File was rejected',
              })
            }
          } catch (error) {
            summary.error += 1
            patchItem(item.id, { status: 'error', message: toApiError(error).message })
          }
        }
      }

      const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker)
      await Promise.all(workers)

      if (runId === runIdRef.current) {
        setIsActive(false)
        void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all })
        void queryClient.invalidateQueries({ queryKey: queryKeys.stats })
        void queryClient.invalidateQueries({ queryKey: queryKeys.folders })
        void queryClient.invalidateQueries({ queryKey: ['search'] })
      }

      return summary
    },
    [patchItem, queryClient],
  )

  return { items, isActive, start, reset }
}
