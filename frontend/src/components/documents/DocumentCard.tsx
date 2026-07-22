import { FileText, Star } from 'lucide-react'

import type { DocumentRead } from '../../api/types'
import { categoryLabel, fileTypeLabel, formatBytes, formatDate } from '../../lib/format'
import { cn } from '../../lib/cn'
import { Badge } from '../ui'
import { StatusBadge } from './StatusBadge'
import { TagList } from './TagList'

interface DocumentCardProps {
  document: DocumentRead
  snippet?: string | null
  selected?: boolean
  onSelect: (id: string) => void
}

export function DocumentCard({ document, snippet, selected, onSelect }: DocumentCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(document.id)}
      aria-pressed={selected}
      className={cn(
        'group flex h-full w-full flex-col rounded-xl border bg-paper p-4 text-left transition-all',
        'hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/40',
        selected ? 'border-court-500 ring-1 ring-court-500/40' : 'border-line',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sand-100 text-ink-500">
            <FileText className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <span className="rounded bg-sand-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-500">
            {fileTypeLabel(document.extension, document.mime_type)}
          </span>
        </span>
        {document.is_favorite ? (
          <Star className="h-4 w-4 fill-court-500 text-court-500" aria-label="Favorite" />
        ) : null}
      </div>

      <h3
        className="mt-3 line-clamp-2 text-sm font-semibold text-ink-900"
        title={document.original_filename}
      >
        {document.original_filename}
      </h3>

      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-500">
        {snippet ?? document.summary ?? 'No summary available yet.'}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <StatusBadge status={document.processing_status} />
        {document.category ? (
          <Badge tone="accent">{categoryLabel(document.category)}</Badge>
        ) : null}
      </div>

      {document.tags.length > 0 ? (
        <div className="mt-2">
          <TagList tags={document.tags} max={3} />
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px] text-ink-400">
        <span>{formatBytes(document.size_bytes)}</span>
        <span>{formatDate(document.created_at)}</span>
      </div>
    </button>
  )
}
