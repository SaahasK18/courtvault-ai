import { apiClient } from './client'
import type { FolderRead, FolderTree } from './types'

export async function getFolderTree(): Promise<FolderTree> {
  const { data } = await apiClient.get<FolderTree>('/api/folders')
  return data
}

export interface CreateFolderInput {
  name: string
  parent_id?: string | null
}

export async function createFolder(input: CreateFolderInput): Promise<FolderRead> {
  const { data } = await apiClient.post<FolderRead>('/api/folders', input)
  return data
}

export interface UpdateFolderInput {
  name?: string
  parent_id?: string | null
}

export async function updateFolder(
  id: string,
  input: UpdateFolderInput,
): Promise<FolderRead> {
  const { data } = await apiClient.patch<FolderRead>(`/api/folders/${id}`, input)
  return data
}

export async function deleteFolder(id: string): Promise<void> {
  await apiClient.delete(`/api/folders/${id}`)
}
