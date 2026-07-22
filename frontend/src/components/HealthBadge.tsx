import { Activity, AlertTriangle, Loader2 } from 'lucide-react'

import { useHealth } from '../hooks/useHealth'

export function HealthBadge() {
  const { data, isPending, isError, error, refetch, isRefetching } = useHealth()

  if (isPending) {
    return (
      <span
        role="status"
        aria-live="polite"
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-xs font-medium text-ink-500"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        <span className="hidden sm:inline">Checking API…</span>
      </span>
    )
  }

  if (isError) {
    return (
      <span
        role="alert"
        className="inline-flex items-center gap-1.5 rounded-full border border-red-600/20 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"
      >
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">
          API offline{error?.status ? ` (${error.status})` : ''}
        </span>
        <button
          type="button"
          onClick={() => void refetch()}
          className="rounded font-semibold underline-offset-2 hover:underline focus-visible:outline-none"
        >
          Retry
        </button>
      </span>
    )
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/20 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
      title={`${data.app} · ${data.env} · v${data.version}`}
    >
      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">API {data.status}</span>
      {isRefetching ? (
        <Loader2 className="h-3 w-3 animate-spin opacity-70" aria-hidden="true" />
      ) : null}
    </span>
  )
}
