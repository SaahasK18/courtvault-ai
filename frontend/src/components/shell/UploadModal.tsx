import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { FileRejection } from 'react-dropzone'
import { useDropzone } from 'react-dropzone'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CopyCheck,
  FileText,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react'

import { useFolders } from '../../hooks/useFolders'
import { useUploadQueue } from '../../hooks/useUploadQueue'
import type { UploadItem } from '../../hooks/useUploadQueue'
import { flattenFolders } from '../../lib/folders'
import { formatBytes } from '../../lib/format'
import { Button, Dropdown, Modal, useToast } from '../ui'
import type { DropdownOption } from '../ui'

interface UploadModalProps {
  open: boolean
  onClose: () => void
  initialFolderId?: string | null
}

const ACCEPT = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'text/plain': ['.txt'],
  'text/markdown': ['.md', '.markdown'],
}

const MAX_SIZE = 25 * 1024 * 1024
const SUPPORTED_LABEL = 'PDF, DOCX, TXT, or Markdown'

export function UploadModal({ open, onClose, initialFolderId = null }: UploadModalProps) {
  const [pending, setPending] = useState<File[]>([])
  const [folderId, setFolderId] = useState<string>(initialFolderId ?? '')
  const { data: folderData } = useFolders()
  const { items, isActive, start, reset } = useUploadQueue()
  const toast = useToast()

  const hasRun = items.length > 0

  useEffect(() => {
    if (open) {
      setPending([])
      setFolderId(initialFolderId ?? '')
      reset()
    }
  }, [open, initialFolderId, reset])

  const onDrop = useCallback((accepted: File[], rejections: FileRejection[]) => {
    setPending((current) => {
      const seen = new Set(current.map((file) => `${file.name}:${file.size}`))
      const additions = accepted.filter((file) => !seen.has(`${file.name}:${file.size}`))
      return [...current, ...additions]
    })
    for (const rejection of rejections) {
      const tooBig = rejection.errors.some((error) => error.code === 'file-too-large')
      toast.push({
        tone: 'error',
        title: `Can't add ${rejection.file.name}`,
        message: tooBig
          ? `Exceeds the ${formatBytes(MAX_SIZE)} limit.`
          : `Unsupported file type. Accepted: ${SUPPORTED_LABEL}.`,
      })
    }
  }, [toast])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPT,
    maxSize: MAX_SIZE,
    disabled: isActive,
  })

  const folderOptions: DropdownOption<string>[] = [
    { value: '', label: 'No folder (root)' },
    ...flattenFolders(folderData?.items ?? []).map((folder) => ({
      value: folder.id,
      label: `${'\u00A0\u00A0'.repeat(folder.depth)}${folder.name}`,
    })),
  ]

  const removePending = (index: number) => {
    setPending((current) => current.filter((_, i) => i !== index))
  }

  const handleUpload = async () => {
    if (pending.length === 0) return
    const filesToUpload = pending
    setPending([])
    const summary = await start(filesToUpload, folderId || null)

    if (summary.created > 0) {
      toast.push({
        tone: 'success',
        title: `Added ${summary.created} document${summary.created === 1 ? '' : 's'}`,
        message:
          summary.duplicate > 0 ? `${summary.duplicate} skipped as duplicates.` : undefined,
      })
    }
    if (summary.error > 0) {
      toast.push({
        tone: 'error',
        title: `${summary.error} file${summary.error === 1 ? '' : 's'} failed`,
        message: 'See the details in the upload panel.',
      })
    }
  }

  const startOver = () => {
    reset()
    setPending([])
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload documents"
      description={`${SUPPORTED_LABEL} · up to ${formatBytes(MAX_SIZE)} each`}
      size="lg"
      footer={
        hasRun ? (
          <>
            <Button variant="secondary" onClick={startOver} disabled={isActive}>
              Upload more
            </Button>
            <Button onClick={onClose} disabled={isActive}>
              {isActive ? 'Uploading…' : 'Done'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => void handleUpload()}
              disabled={pending.length === 0}
              leftIcon={<UploadCloud className="h-4 w-4" aria-hidden="true" />}
            >
              Upload {pending.length > 0 ? `(${pending.length})` : ''}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {!hasRun ? (
          <>
            {folderOptions.length > 1 ? (
              <Dropdown
                label="Destination folder"
                hideLabel={false}
                value={folderId}
                options={folderOptions}
                onChange={setFolderId}
              />
            ) : null}

            <div
              {...getRootProps()}
              className={[
                'court-grid flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors',
                isDragActive
                  ? 'border-court-500 bg-court-500/5'
                  : 'border-line bg-sand-50 hover:border-court-400',
              ].join(' ')}
            >
              <input {...getInputProps()} aria-label="Choose files to upload" />
              <UploadCloud className="mb-3 h-8 w-8 text-court-500" aria-hidden="true" />
              <p className="text-sm font-medium text-ink-900">
                {isDragActive ? 'Drop files here' : 'Drag & drop files, or click to browse'}
              </p>
              <p className="mt-1 text-xs text-ink-500">
                {SUPPORTED_LABEL} · up to {formatBytes(MAX_SIZE)} each
              </p>
            </div>

            {pending.length > 0 ? (
              <ul className="space-y-2" aria-label="Files ready to upload">
                {pending.map((file, index) => (
                  <li
                    key={`${file.name}:${file.size}`}
                    className="flex items-center gap-3 rounded-lg border border-line bg-paper px-3 py-2"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm text-ink-900">
                      {file.name}
                    </span>
                    <span className="shrink-0 text-xs text-ink-500">{formatBytes(file.size)}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => removePending(index)}
                      className="shrink-0 rounded p-1 text-ink-400 hover:bg-sand-100 hover:text-ink-700 focus-visible:outline-none"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <ul className="space-y-2" aria-label="Upload progress">
            {items.map((item) => (
              <UploadRow key={item.id} item={item} />
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}

const STATUS_PRESENTATION: Record<
  UploadItem['status'],
  { label: string; className: string; icon: ReactNode }
> = {
  queued: {
    label: 'Queued',
    className: 'text-ink-500',
    icon: <Clock className="h-4 w-4" aria-hidden="true" />,
  },
  uploading: {
    label: 'Uploading',
    className: 'text-sky-600',
    icon: <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />,
  },
  processing: {
    label: 'Processing',
    className: 'text-sky-600',
    icon: <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />,
  },
  success: {
    label: 'Added',
    className: 'text-emerald-600',
    icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" />,
  },
  duplicate: {
    label: 'Duplicate',
    className: 'text-amber-600',
    icon: <CopyCheck className="h-4 w-4" aria-hidden="true" />,
  },
  error: {
    label: 'Failed',
    className: 'text-red-600',
    icon: <AlertCircle className="h-4 w-4" aria-hidden="true" />,
  },
}

function UploadRow({ item }: { item: UploadItem }) {
  const presentation = STATUS_PRESENTATION[item.status]
  const showBar = item.status === 'uploading' || item.status === 'processing'

  return (
    <li className="rounded-lg border border-line bg-paper px-3 py-2.5">
      <div className="flex items-center gap-3">
        <FileText className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-900">
          {item.file.name}
        </span>
        <span className="shrink-0 text-xs text-ink-500">{formatBytes(item.file.size)}</span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${presentation.className}`}
        >
          {presentation.icon}
          {presentation.label}
        </span>
      </div>

      {showBar ? (
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand-200"
          role="progressbar"
          aria-valuenow={item.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Uploading ${item.file.name}`}
        >
          <div
            className="h-full rounded-full bg-court-500 transition-all"
            style={{ width: `${item.status === 'processing' ? 100 : item.progress}%` }}
          />
        </div>
      ) : null}

      {item.message && (item.status === 'error' || item.status === 'duplicate') ? (
        <p
          className={`mt-1.5 text-xs ${item.status === 'error' ? 'text-red-600' : 'text-amber-600'}`}
        >
          {item.message}
        </p>
      ) : null}
    </li>
  )
}
