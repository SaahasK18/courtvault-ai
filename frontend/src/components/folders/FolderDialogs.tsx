import { useState } from 'react'
import type { FormEvent } from 'react'

import type { FolderTreeNode } from '../../api/types'
import {
  useCreateFolder,
  useDeleteFolder,
  useUpdateFolder,
} from '../../hooks/useFolders'
import { Button, Input, Modal, useToast } from '../ui'

export type FolderDialogState =
  | { kind: 'create'; parentId: string | null; parentName?: string }
  | { kind: 'rename'; folder: FolderTreeNode }
  | null

interface FolderFormDialogProps {
  dialog: FolderDialogState
  onClose: () => void
}

export function FolderFormDialog({ dialog, onClose }: FolderFormDialogProps) {
  const createMutation = useCreateFolder()
  const updateMutation = useUpdateFolder()
  const toast = useToast()
  const [name, setName] = useState('')

  // Sync the field to the active dialog without an effect.
  const dialogKey = dialog?.kind === 'rename' ? `rename:${dialog.folder.id}` : dialog?.kind ?? 'closed'
  const [lastKey, setLastKey] = useState('')
  if (dialog && dialogKey !== lastKey) {
    setLastKey(dialogKey)
    setName(dialog.kind === 'rename' ? dialog.folder.name : '')
  }

  const isPending = createMutation.isPending || updateMutation.isPending

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || !dialog) return

    if (dialog.kind === 'create') {
      createMutation.mutate(
        { name: trimmed, parent_id: dialog.parentId },
        {
          onSuccess: () => {
            toast.push({ tone: 'success', title: 'Folder created' })
            onClose()
          },
          onError: (error) =>
            toast.push({ tone: 'error', title: 'Could not create folder', message: error.message }),
        },
      )
    } else {
      updateMutation.mutate(
        { id: dialog.folder.id, input: { name: trimmed } },
        {
          onSuccess: () => {
            toast.push({ tone: 'success', title: 'Folder renamed' })
            onClose()
          },
          onError: (error) =>
            toast.push({ tone: 'error', title: 'Could not rename folder', message: error.message }),
        },
      )
    }
  }

  const title = dialog?.kind === 'rename' ? 'Rename folder' : 'New folder'
  const description =
    dialog?.kind === 'create' && dialog.parentName
      ? `Create a subfolder inside “${dialog.parentName}”.`
      : dialog?.kind === 'create'
        ? 'Create a top-level folder.'
        : undefined

  return (
    <Modal
      open={dialog !== null}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="folder-form" isLoading={isPending} disabled={!name.trim()}>
            {dialog?.kind === 'rename' ? 'Save' : 'Create'}
          </Button>
        </>
      }
    >
      <form id="folder-form" onSubmit={onSubmit}>
        <Input
          label="Folder name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Western Conference"
          maxLength={255}
          autoFocus
        />
      </form>
    </Modal>
  )
}

interface DeleteFolderDialogProps {
  target: FolderTreeNode | null
  onClose: () => void
  onDeleted?: (id: string) => void
}

export function DeleteFolderDialog({ target, onClose, onDeleted }: DeleteFolderDialogProps) {
  const deleteMutation = useDeleteFolder()
  const toast = useToast()

  const blocked = target ? target.document_count > 0 || target.children.length > 0 : false

  const confirm = () => {
    if (!target) return
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.push({ tone: 'success', title: 'Folder deleted' })
        onDeleted?.(target.id)
        onClose()
      },
      onError: (error) => {
        toast.push({
          tone: 'error',
          title: 'Could not delete folder',
          message:
            error.code === 'FOLDER_NOT_EMPTY'
              ? 'Move or remove its documents and subfolders first.'
              : error.message,
        })
        onClose()
      },
    })
  }

  return (
    <Modal
      open={target !== null}
      onClose={onClose}
      title="Delete folder?"
      description="Folders can only be deleted when empty."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={confirm}
            isLoading={deleteMutation.isPending}
            disabled={blocked}
          >
            Delete
          </Button>
        </>
      }
    >
      {blocked ? (
        <p className="text-sm text-ink-700">
          <span className="font-medium">“{target?.name}”</span> isn&apos;t empty. Move or remove its
          {target && target.document_count > 0 ? ` ${target.document_count} document(s)` : ''}
          {target && target.children.length > 0 ? ' and subfolders' : ''} before deleting.
        </p>
      ) : (
        <p className="text-sm text-ink-700">
          {target ? `“${target.name}” will be deleted.` : 'This folder will be deleted.'}
        </p>
      )}
    </Modal>
  )
}
