import { ChevronLeft, ChevronRight } from 'lucide-react'

import type { Pagination as PaginationMeta } from '../../api/types'
import { Button } from '../ui'

interface PaginationProps {
  pagination: PaginationMeta
  onPageChange: (page: number) => void
}

export function Pagination({ pagination, onPageChange }: PaginationProps) {
  const { page, total_pages, total_items, page_size } = pagination
  if (total_pages <= 1) return null

  const start = (page - 1) * page_size + 1
  const end = Math.min(page * page_size, total_items)

  return (
    <nav
      className="mt-6 flex items-center justify-between gap-4"
      aria-label="Pagination"
    >
      <p className="text-sm text-ink-500">
        Showing <span className="font-medium text-ink-700">{start}</span>–
        <span className="font-medium text-ink-700">{end}</span> of{' '}
        <span className="font-medium text-ink-700">{total_items}</span>
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        >
          Previous
        </Button>
        <span className="text-sm tabular-nums text-ink-500" aria-current="page">
          {page} / {total_pages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= total_pages}
          onClick={() => onPageChange(page + 1)}
          rightIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
        >
          Next
        </Button>
      </div>
    </nav>
  )
}
