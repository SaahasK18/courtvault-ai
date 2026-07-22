import { LayoutGrid, List } from 'lucide-react'

import { cn } from '../../lib/cn'

export type DocumentView = 'grid' | 'list'

interface ViewToggleProps {
  value: DocumentView
  onChange: (view: DocumentView) => void
}

const OPTIONS: Array<{ value: DocumentView; label: string; icon: typeof List }> = [
  { value: 'grid', label: 'Grid view', icon: LayoutGrid },
  { value: 'list', label: 'List view', icon: List },
]

export function ViewToggle({ value, onChange }: ViewToggleProps) {
  return (
    <div
      role="group"
      aria-label="Display mode"
      className="inline-flex items-center rounded-lg border border-line bg-paper p-0.5"
    >
      {OPTIONS.map(({ value: option, label, icon: Icon }) => {
        const isActive = option === value
        return (
          <button
            key={option}
            type="button"
            aria-label={label}
            aria-pressed={isActive}
            onClick={() => onChange(option)}
            className={cn(
              'inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30',
              isActive ? 'bg-court-500/10 text-court-700' : 'text-ink-400 hover:text-ink-700',
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}
