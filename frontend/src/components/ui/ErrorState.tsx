import { AlertTriangle, RefreshCw } from 'lucide-react'

import { cn } from '../../lib/cn'
import { Button } from './Button'

interface ErrorStateProps {
  title?: string
  message?: string
  onRetry?: () => void
  className?: string
}

export function ErrorState({
  title = 'Something went wrong',
  message = 'We could not load this content. Check that the API is running and try again.',
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-red-600/20 bg-red-50 px-6 py-12 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-red-100 text-red-600 ring-1 ring-red-600/20"
      >
        <AlertTriangle className="h-6 w-6" />
      </span>
      <h3 className="text-base font-semibold text-red-800">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-red-700/80">{message}</p>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          className="mt-5"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
        >
          Try again
        </Button>
      ) : null}
    </div>
  )
}
