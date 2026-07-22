import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { toApiError, type ApiError } from '../api/client'
import {
  createFolder,
  deleteFolder,
  getFolderTree,
  updateFolder,
  type CreateFolderInput,
  type UpdateFolderInput,
} from '../api/folders'
import type { FolderRead, FolderTree } from '../api/types'
import { queryKeys } from '../lib/queryKeys'

export function useFolders() {
  return useQuery<FolderTree, ApiError>({
    queryKey: queryKeys.folders,
    queryFn: async () => {
      try {
        return await getFolderTree()
      } catch (error) {
        throw toApiError(error)
      }
    },
  })
}

function useInvalidateFolders() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.folders })
    void queryClient.invalidateQueries({ queryKey: queryKeys.stats })
  }
}

export function useCreateFolder() {
  const invalidate = useInvalidateFolders()
  return useMutation<FolderRead, ApiError, CreateFolderInput>({
    mutationFn: async (input) => {
      try {
        return await createFolder(input)
      } catch (error) {
        throw toApiError(error)
      }
    },
    onSuccess: invalidate,
  })
}

export function useUpdateFolder() {
  const invalidate = useInvalidateFolders()
  return useMutation<FolderRead, ApiError, { id: string; input: UpdateFolderInput }>({
    mutationFn: async ({ id, input }) => {
      try {
        return await updateFolder(id, input)
      } catch (error) {
        throw toApiError(error)
      }
    },
    onSuccess: invalidate,
  })
}

export function useDeleteFolder() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateFolders()
  return useMutation<void, ApiError, string>({
    mutationFn: async (id) => {
      try {
        await deleteFolder(id)
      } catch (error) {
        throw toApiError(error)
      }
    },
    onSuccess: () => {
      invalidate()
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all })
    },
  })
}
