import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'

import type { FolderTreeNode } from '../../api/types'
import { useFolders } from '../../hooks/useFolders'
import { cn } from '../../lib/cn'
import { ErrorState, Skeleton } from '../ui'
import {
  DeleteFolderDialog,
  FolderFormDialog,
  type FolderDialogState,
} from '../folders/FolderDialogs'

interface FolderTreePaneProps {
  selectedFolderId: string | null
  onSelectFolder: (id: string | null) => void
}

export function FolderTreePane({ selectedFolderId, onSelectFolder }: FolderTreePaneProps) {
  const { data, isPending, isError, refetch } = useFolders()
  const [dialog, setDialog] = useState<FolderDialogState>(null)
  const [deleteTarget, setDeleteTarget] = useState<FolderTreeNode | null>(null)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  const nodes = data?.items ?? []

  const toggleCollapse = (id: string) => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-widest text-ink-400">
          Folders
        </h2>
        <button
          type="button"
          aria-label="New top-level folder"
          onClick={() => setDialog({ kind: 'create', parentId: null })}
          className="rounded-md p-1 text-ink-500 transition-colors hover:bg-sand-100 hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30"
        >
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => onSelectFolder(null)}
        aria-current={selectedFolderId === null}
        className={cn(
          'flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors',
          selectedFolderId === null
            ? 'bg-court-500/10 text-court-700'
            : 'text-ink-700 hover:bg-sand-100',
        )}
      >
        <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>All documents</span>
      </button>

      <div className="mt-1 min-h-0 flex-1 overflow-y-auto">
        {isPending ? (
          <div className="space-y-1.5 pt-1">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-8 w-full rounded-lg" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            className="mt-2 px-2 py-6"
            title="Folders unavailable"
            message="Couldn't load folders."
            onRetry={() => void refetch()}
          />
        ) : nodes.length === 0 ? (
          <p className="px-2.5 pt-3 text-xs leading-relaxed text-ink-400">
            No folders yet. Create one to organize documents.
          </p>
        ) : (
          <ul className="pt-1">
            {nodes.map((node) => (
              <FolderNodeRow
                key={node.id}
                node={node}
                depth={0}
                selectedFolderId={selectedFolderId}
                collapsed={collapsed}
                onToggleCollapse={toggleCollapse}
                onSelect={onSelectFolder}
                onAddChild={(parent) =>
                  setDialog({ kind: 'create', parentId: parent.id, parentName: parent.name })
                }
                onRename={(folder) => setDialog({ kind: 'rename', folder })}
                onDelete={(folder) => setDeleteTarget(folder)}
              />
            ))}
          </ul>
        )}
      </div>

      <FolderFormDialog dialog={dialog} onClose={() => setDialog(null)} />
      <DeleteFolderDialog
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={(id) => {
          if (id === selectedFolderId) onSelectFolder(null)
        }}
      />
    </div>
  )
}

interface FolderNodeRowProps {
  node: FolderTreeNode
  depth: number
  selectedFolderId: string | null
  collapsed: Set<string>
  onToggleCollapse: (id: string) => void
  onSelect: (id: string | null) => void
  onAddChild: (parent: FolderTreeNode) => void
  onRename: (folder: FolderTreeNode) => void
  onDelete: (folder: FolderTreeNode) => void
}

function FolderNodeRow({
  node,
  depth,
  selectedFolderId,
  collapsed,
  onToggleCollapse,
  onSelect,
  onAddChild,
  onRename,
  onDelete,
}: FolderNodeRowProps) {
  const hasChildren = node.children.length > 0
  const isCollapsed = collapsed.has(node.id)
  const isSelected = node.id === selectedFolderId

  return (
    <li>
      <div
        className={cn(
          'group flex items-center gap-1 rounded-lg pr-1 transition-colors',
          isSelected ? 'bg-court-500/10' : 'hover:bg-sand-100',
        )}
        style={{ paddingLeft: depth * 14 }}
      >
        {hasChildren ? (
          <button
            type="button"
            aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
            aria-expanded={!isCollapsed}
            onClick={() => onToggleCollapse(node.id)}
            className="rounded p-0.5 text-ink-400 hover:text-ink-700 focus-visible:outline-none"
          >
            {isCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        ) : (
          <span className="w-[18px] shrink-0" aria-hidden="true" />
        )}

        <button
          type="button"
          onClick={() => onSelect(node.id)}
          aria-current={isSelected}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 rounded py-1.5 text-left text-sm focus-visible:outline-none',
            isSelected ? 'font-semibold text-court-700' : 'text-ink-700',
          )}
        >
          <span className="truncate">{node.name}</span>
          <span className="shrink-0 text-xs tabular-nums text-ink-400">{node.document_count}</span>
        </button>

        <div className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          <RowAction label={`Add subfolder to ${node.name}`} onClick={() => onAddChild(node)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </RowAction>
          <RowAction label={`Rename ${node.name}`} onClick={() => onRename(node)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </RowAction>
          <RowAction
            label={`Delete ${node.name}`}
            onClick={() => onDelete(node)}
            className="hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </RowAction>
        </div>
      </div>

      {hasChildren && !isCollapsed ? (
        <ul>
          {node.children.map((child) => (
            <FolderNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedFolderId={selectedFolderId}
              collapsed={collapsed}
              onToggleCollapse={onToggleCollapse}
              onSelect={onSelect}
              onAddChild={onAddChild}
              onRename={onRename}
              onDelete={onDelete}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

function RowAction({
  label,
  onClick,
  children,
  className,
}: {
  label: string
  onClick: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'rounded p-1 text-ink-400 transition-colors hover:bg-sand-200 hover:text-ink-900 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30',
        className,
      )}
    >
      {children}
    </button>
  )
}
