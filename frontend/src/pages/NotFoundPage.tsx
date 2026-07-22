import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span
        aria-hidden="true"
        className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-court-500/10 text-court-600 ring-1 ring-court-500/25"
      >
        <Compass className="h-6 w-6" />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight text-ink-900">Off the court</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-500">
        That page doesn&apos;t exist. Head back to the dashboard to keep going.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-court-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-court-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/40"
      >
        Back to dashboard
      </Link>
    </div>
  )
}
