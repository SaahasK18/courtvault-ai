import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'

import { cn } from '../../lib/cn'

export interface DropdownOption<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

interface DropdownProps<T extends string> {
  label: string
  value: T
  options: ReadonlyArray<DropdownOption<T>>
  onChange: (value: T) => void
  /** Visually hide the label; still announced to assistive tech. */
  hideLabel?: boolean
  className?: string
  buttonClassName?: string
}

export function Dropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = true,
  className,
  buttonClassName,
}: DropdownProps<T>) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selected = options.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <span className={cn('mb-1.5 block text-sm font-medium text-ink-700', hideLabel && 'sr-only')}>
        {label}
      </span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={hideLabel ? `${label}: ${selected?.label ?? 'select'}` : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          'inline-flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-line bg-paper px-3 text-sm font-medium text-ink-900',
          'transition-colors hover:bg-sand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30',
          buttonClassName,
        )}
      >
        <span className="flex items-center gap-2 truncate">
          {selected?.icon}
          <span className="truncate">{selected?.label ?? 'Select'}</span>
        </span>
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 text-ink-400 transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          aria-label={label}
          className="absolute z-30 mt-1 max-h-72 w-full min-w-[10rem] overflow-auto rounded-lg border border-line bg-paper py-1 shadow-lg"
        >
          {options.map((option) => {
            const isSelected = option.value === value
            return (
              <li key={option.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.value)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm',
                    'hover:bg-sand-100 focus-visible:bg-sand-100 focus-visible:outline-none',
                    isSelected ? 'font-semibold text-court-700' : 'text-ink-700',
                  )}
                >
                  <span className="flex items-center gap-2 truncate">
                    {option.icon}
                    <span className="truncate">{option.label}</span>
                  </span>
                  {isSelected ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
