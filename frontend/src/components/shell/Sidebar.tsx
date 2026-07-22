import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import { Files, LayoutDashboard, Star, Tag, UploadCloud } from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'

import { useStats } from '../../hooks/useStats'
import { categoryLabel, formatBytes } from '../../lib/format'
import { cn } from '../../lib/cn'
import { Button } from '../ui'
import { BrandMark } from './BrandMark'

type IconType = ComponentType<SVGProps<SVGSVGElement>>

interface NavItem {
  to: string
  label: string
  icon: IconType
  end?: boolean
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/favorites', label: 'Favorites', icon: Star },
]

interface SidebarProps {
  onNavigate?: () => void
  onUpload: () => void
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
    isActive
      ? 'bg-court-500/15 text-white ring-1 ring-court-500/30'
      : 'text-bone-200 hover:bg-navy-800 hover:text-white',
  )

export function Sidebar({ onNavigate, onUpload }: SidebarProps) {
  const { data: stats } = useStats()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const activeCategory = searchParams.get('category') ?? ''

  const onVault = location.pathname === '/documents'
  const vaultActive = onVault && !activeCategory

  const categories = stats
    ? Object.entries(stats.documents_by_category)
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1])
    : []

  return (
    <div className="court-grid-dark flex h-full flex-col bg-navy-900 px-4 py-5">
      <div className="mb-6 flex items-center gap-3 px-1">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-court-500/15 text-court-400 ring-1 ring-court-500/30">
          <BrandMark className="h-6 w-6" />
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-wide text-white">CourtVault</p>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-court-400">AI</p>
        </div>
      </div>

      <Button
        onClick={onUpload}
        fullWidth
        leftIcon={<UploadCloud className="h-4 w-4" aria-hidden="true" />}
      >
        Upload
      </Button>

      <nav aria-label="Primary" className="mt-6 flex flex-col gap-1">
        <NavLink to="/" end onClick={onNavigate} className={navLinkClass}>
          <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Dashboard</span>
        </NavLink>

        <Link
          to="/documents"
          onClick={onNavigate}
          aria-current={vaultActive ? 'page' : undefined}
          className={cn(
            'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            vaultActive
              ? 'bg-court-500/15 text-white ring-1 ring-court-500/30'
              : 'text-bone-200 hover:bg-navy-800 hover:text-white',
          )}
        >
          <Files className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Vault</span>
        </Link>

        {NAV_ITEMS.filter((item) => item.to !== '/').map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate} className={navLinkClass}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {categories.length > 0 ? (
        <div className="mt-7">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-widest text-bone-400">
            Categories
          </p>
          <div className="mt-2 flex flex-col gap-0.5">
            {categories.map(([category, count]) => {
              const isActive = onVault && activeCategory === category
              return (
                <Link
                  key={category}
                  to={`/documents?category=${encodeURIComponent(category)}`}
                  onClick={onNavigate}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors',
                    isActive
                      ? 'bg-navy-800 text-white'
                      : 'text-bone-300 hover:bg-navy-800 hover:text-white',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Tag className="h-3.5 w-3.5 shrink-0 text-bone-400" aria-hidden="true" />
                    <span className="truncate">{categoryLabel(category)}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-bone-400">{count}</span>
                </Link>
              )
            })}
          </div>
        </div>
      ) : null}

      <div className="mt-auto pt-6">
        <StorageSummary
          totalDocuments={stats?.total_documents}
          totalBytes={stats?.total_storage_bytes}
          processing={stats?.processing_count}
          failed={stats?.failed_count}
        />
      </div>
    </div>
  )
}

interface StorageSummaryProps {
  totalDocuments?: number
  totalBytes?: number
  processing?: number
  failed?: number
}

function StorageSummary({ totalDocuments, totalBytes, processing, failed }: StorageSummaryProps) {
  const hasData = totalDocuments !== undefined

  return (
    <div className="rounded-xl border border-navy-700 bg-navy-800/60 p-3.5">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-bone-400">Library</p>
      {hasData ? (
        <dl className="mt-2.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <dt className="text-bone-300">Documents</dt>
            <dd className="font-semibold tabular-nums text-white">{totalDocuments}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-bone-300">Storage</dt>
            <dd className="font-semibold tabular-nums text-white">
              {formatBytes(totalBytes ?? 0)}
            </dd>
          </div>
          {processing ? (
            <div className="flex items-center justify-between">
              <dt className="text-bone-300">Processing</dt>
              <dd className="font-semibold tabular-nums text-sky-300">{processing}</dd>
            </div>
          ) : null}
          {failed ? (
            <div className="flex items-center justify-between">
              <dt className="text-bone-300">Failed</dt>
              <dd className="font-semibold tabular-nums text-red-300">{failed}</dd>
            </div>
          ) : null}
        </dl>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-bone-400">
          Connect the API to see your library summary.
        </p>
      )}
    </div>
  )
}
