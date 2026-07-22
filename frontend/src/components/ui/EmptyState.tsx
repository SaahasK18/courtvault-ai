import type { ComponentType, ReactNode, SVGProps } from 'react'

import { cn } from '../../lib/cn'

interface EmptyStateProps {
  icon: ComponentType<SVGProps<SVGSVGElement>>
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'court-grid flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-paper px-6 py-14 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-court-500/10 text-court-600 ring-1 ring-court-500/25"
      >
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="text-base font-semibold text-ink-900">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-500">{description}</p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}
