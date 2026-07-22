import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Menu, Search, UploadCloud } from 'lucide-react'

import { HealthBadge } from '../HealthBadge'
import { Button, Input } from '../ui'

interface TopBarProps {
  onOpenSidebar: () => void
  onUpload: () => void
}

export function TopBar({ onOpenSidebar, onUpload }: TopBarProps) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [term, setTerm] = useState('')

  // Keep the field in sync when the URL query changes (e.g. back/forward).
  useEffect(() => {
    setTerm(searchParams.get('q') ?? '')
  }, [searchParams])

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = term.trim()
    navigate(trimmed ? `/documents?q=${encodeURIComponent(trimmed)}` : '/documents')
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-sand-50/90 px-4 backdrop-blur md:px-6">
      <Button
        variant="ghost"
        size="sm"
        className="h-9 w-9 px-0 md:hidden"
        aria-label="Open navigation menu"
        onClick={onOpenSidebar}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </Button>

      <form onSubmit={onSubmit} className="flex-1" role="search">
        <Input
          label="Search documents"
          hideLabel
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search documents, players, tactics…"
          leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          className="max-w-xl"
          containerClassName="max-w-xl"
        />
      </form>

      <div className="flex items-center gap-2">
        <HealthBadge />
        <Button
          className="hidden sm:inline-flex"
          size="sm"
          onClick={onUpload}
          leftIcon={<UploadCloud className="h-4 w-4" aria-hidden="true" />}
        >
          Upload
        </Button>
      </div>
    </header>
  )
}
