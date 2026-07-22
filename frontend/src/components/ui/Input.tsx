import { forwardRef, useId } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'

import { cn } from '../../lib/cn'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  hint?: string
  error?: string
  leftIcon?: ReactNode
  /** Visually hide the label but keep it available to screen readers. */
  hideLabel?: boolean
  containerClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    leftIcon,
    hideLabel = false,
    className,
    containerClassName,
    id,
    ...rest
  },
  ref,
) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`

  return (
    <div className={cn('w-full', containerClassName)}>
      {label ? (
        <label
          htmlFor={inputId}
          className={cn(
            'mb-1.5 block text-sm font-medium text-ink-700',
            hideLabel && 'sr-only',
          )}
        >
          {label}
        </label>
      ) : null}
      <div className="relative">
        {leftIcon ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400"
          >
            {leftIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={cn(hint && hintId, error && errorId) || undefined}
          className={cn(
            'h-10 w-full rounded-lg border border-line bg-paper text-sm text-ink-900 placeholder:text-ink-400',
            'transition-colors focus-visible:border-court-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30',
            'disabled:cursor-not-allowed disabled:bg-sand-100',
            leftIcon ? 'pl-9 pr-3' : 'px-3',
            error && 'border-red-400 focus-visible:border-red-500 focus-visible:ring-red-500/30',
            className,
          )}
          {...rest}
        />
      </div>
      {error ? (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-xs text-ink-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
})
