import { useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'

import { cn } from '../../lib/cn'

export interface TabItem {
  id: string
  label: string
  icon?: ReactNode
  badge?: ReactNode
}

interface TabsProps {
  tabs: TabItem[]
  value: string
  onChange: (id: string) => void
  /** Stable prefix used to link tabs and panels via aria attributes. */
  idBase: string
  label: string
  className?: string
}

function tabId(idBase: string, id: string): string {
  return `${idBase}-tab-${id}`
}

function panelId(idBase: string, id: string): string {
  return `${idBase}-panel-${id}`
}

export function Tabs({ tabs, value, onChange, idBase, label, className }: TabsProps) {
  const listRef = useRef<HTMLDivElement>(null)

  const focusTab = (index: number) => {
    const clamped = (index + tabs.length) % tabs.length
    const next = tabs[clamped]
    onChange(next.id)
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    buttons?.[clamped]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = tabs.findIndex((tab) => tab.id === value)
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault()
        focusTab(currentIndex + 1)
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault()
        focusTab(currentIndex - 1)
        break
      case 'Home':
        event.preventDefault()
        focusTab(0)
        break
      case 'End':
        event.preventDefault()
        focusTab(tabs.length - 1)
        break
      default:
        break
    }
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        'flex items-center gap-1 overflow-x-auto border-b border-line',
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === value
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={tabId(idBase, tab.id)}
            aria-selected={isActive}
            aria-controls={panelId(idBase, tab.id)}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30',
              isActive
                ? 'border-court-500 text-court-700'
                : 'border-transparent text-ink-500 hover:text-ink-900',
            )}
          >
            {tab.icon}
            {tab.label}
            {tab.badge}
          </button>
        )
      })}
    </div>
  )
}

interface TabPanelProps {
  idBase: string
  tabId: string
  active: boolean
  children: ReactNode
  className?: string
}

export function TabPanel({ idBase, tabId: id, active, children, className }: TabPanelProps) {
  if (!active) return null
  return (
    <div
      role="tabpanel"
      id={panelId(idBase, id)}
      aria-labelledby={tabId(idBase, id)}
      tabIndex={0}
      className={cn('focus-visible:outline-none', className)}
    >
      {children}
    </div>
  )
}
