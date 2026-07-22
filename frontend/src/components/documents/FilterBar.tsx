import { Star } from 'lucide-react'

import { DOCUMENT_CATEGORIES } from '../../api/types'
import { categoryLabel } from '../../lib/format'
import { cn } from '../../lib/cn'
import { Dropdown } from '../ui'
import type { DropdownOption } from '../ui'
import { ViewToggle, type DocumentView } from './ViewToggle'

export type SortValue =
  | 'created_at:desc'
  | 'created_at:asc'
  | 'original_filename:asc'
  | 'original_filename:desc'
  | 'size_bytes:desc'
  | 'size_bytes:asc'

const CATEGORY_OPTIONS: DropdownOption<string>[] = [
  { value: '', label: 'All categories' },
  ...DOCUMENT_CATEGORIES.map((category) => ({ value: category, label: categoryLabel(category) })),
]

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: '', label: 'All statuses' },
  { value: 'completed', label: 'Completed' },
  { value: 'processing', label: 'Processing' },
  { value: 'pending', label: 'Queued' },
  { value: 'failed', label: 'Failed' },
]

const SORT_OPTIONS: DropdownOption<SortValue>[] = [
  { value: 'created_at:desc', label: 'Newest first' },
  { value: 'created_at:asc', label: 'Oldest first' },
  { value: 'original_filename:asc', label: 'Name A–Z' },
  { value: 'original_filename:desc', label: 'Name Z–A' },
  { value: 'size_bytes:desc', label: 'Largest' },
  { value: 'size_bytes:asc', label: 'Smallest' },
]

interface FilterBarProps {
  category: string
  onCategory: (value: string) => void
  status: string
  onStatus: (value: string) => void
  favorite: boolean
  onToggleFavorite: (value: boolean) => void
  showFavoriteToggle: boolean
  sort: SortValue
  onSort: (value: SortValue) => void
  showSort: boolean
  view: DocumentView
  onView: (view: DocumentView) => void
}

export function FilterBar({
  category,
  onCategory,
  status,
  onStatus,
  favorite,
  onToggleFavorite,
  showFavoriteToggle,
  sort,
  onSort,
  showSort,
  view,
  onView,
}: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Dropdown
        label="Filter by category"
        value={category}
        options={CATEGORY_OPTIONS}
        onChange={onCategory}
        className="w-40"
      />
      <Dropdown
        label="Filter by status"
        value={status}
        options={STATUS_OPTIONS}
        onChange={onStatus}
        className="w-36"
      />
      {showFavoriteToggle ? (
        <button
          type="button"
          aria-pressed={favorite}
          onClick={() => onToggleFavorite(!favorite)}
          className={cn(
            'inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30',
            favorite
              ? 'border-court-500/40 bg-court-500/10 text-court-700'
              : 'border-line bg-paper text-ink-700 hover:bg-sand-50',
          )}
        >
          <Star
            className={cn('h-4 w-4', favorite ? 'fill-court-500 text-court-500' : 'text-ink-400')}
            aria-hidden="true"
          />
          Favorites
        </button>
      ) : null}

      <div className="ml-auto flex items-center gap-2">
        {showSort ? (
          <Dropdown
            label="Sort documents"
            value={sort}
            options={SORT_OPTIONS}
            onChange={onSort}
            className="w-40"
          />
        ) : null}
        <ViewToggle value={view} onChange={onView} />
      </div>
    </div>
  )
}
