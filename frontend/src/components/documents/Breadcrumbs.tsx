import { Fragment } from 'react'
import { ChevronRight } from 'lucide-react'

import { cn } from '../../lib/cn'

export interface Crumb {
  label: string
  onSelect?: () => void
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 text-sm">
        {items.map((crumb, index) => {
          const isLast = index === items.length - 1
          return (
            <Fragment key={`${crumb.label}-${index}`}>
              <li>
                {crumb.onSelect && !isLast ? (
                  <button
                    type="button"
                    onClick={crumb.onSelect}
                    className="rounded font-medium text-ink-500 transition-colors hover:text-court-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30"
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span
                    aria-current={isLast ? 'page' : undefined}
                    className={cn('font-medium', isLast ? 'text-ink-900' : 'text-ink-500')}
                  >
                    {crumb.label}
                  </span>
                )}
              </li>
              {!isLast ? (
                <li aria-hidden="true">
                  <ChevronRight className="h-4 w-4 text-ink-400" />
                </li>
              ) : null}
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
