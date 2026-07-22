import { FileText, Star } from 'lucide-react'

import type { DocumentRead } from '../../api/types'
import { categoryLabel, fileTypeLabel, formatBytes, formatDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import { Badge } from '../ui'
import { StatusBadge } from './StatusBadge'
import { TagList } from './TagList'

interface DocumentListRowProps {
  document: DocumentRead
  snippet?: string | null
  selected?: boolean
  onSelect: (id: string) => void
}

export function DocumentListRow({ document, snippet, selected, onSelect }: DocumentListRowProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(document.id)}
      aria-pressed={selected}
      className={cn(
        'flex w-full items-center gap-4 rounded-xl border bg-paper px-4 py-3 text-left transition-colors',
        'hover:bg-sand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/40',
        selected ? 'border-court-500 ring-1 ring-court-500/40' : 'border-line',
      )}
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sand-100 text-ink-500">
        <FileText className="h-4.5 w-4.5" aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-ink-900" title={document.original_filename}>
            {document.original_filename}
          </span>
          {document.is_favorite ? (
            <Star className="h-3.5 w-3.5 shrink-0 fill-court-500 text-court-500" aria-label="Favorite" />
          ) : null}
        </div>
        <p className="mt-0.5 line-clamp-1 text-xs text-ink-500">
          {snippet ?? document.summary ?? 'No summary available yet.'}
        </p>
        {document.tags.length > 0 ? (
          <div className="mt-1.5 hidden sm:block">
            <TagList tags={document.tags} max={4} />
          </div>
        ) : null}
      </div>

      <div className="hidden w-24 shrink-0 md:block">
        {document.category ? (
          <Badge tone="accent">{categoryLabel(document.category)}</Badge>
        ) : (
          <span className="text-xs text-ink-400">—</span>
        )}
      </div>

      <div className="hidden w-16 shrink-0 text-xs font-medium uppercase text-ink-500 sm:block">
        {fileTypeLabel(document.extension, document.mime_type)}
      </div>

      <div className="hidden w-20 shrink-0 text-right text-xs text-ink-500 sm:block">
        {formatBytes(document.size_bytes)}
      </div>

      <div className="w-28 shrink-0">
        <StatusBadge status={document.processing_status} />
      </div>

      <div className="hidden w-24 shrink-0 text-right text-xs text-ink-400 lg:block">
        {formatDate(document.created_at)}
      </div>
    </button>
  )
}
