import { createContext, useContext } from 'react'

export interface UploadModalContextValue {
  /** Open the global upload dialog, optionally targeting a folder. */
  open: (folderId?: string | null) => void
}

export const UploadModalContext = createContext<UploadModalContextValue | null>(null)

export function useUploadModal(): UploadModalContextValue {
  const context = useContext(UploadModalContext)
  if (!context) {
    throw new Error('useUploadModal must be used within the AppShell')
  }
  return context
}
