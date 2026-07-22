import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Database,
  FileSearch,
  FileText,
  FolderTree,
  Sparkles,
  Star,
  Target,
  UploadCloud,
  UserCheck,
} from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'

import type { DocumentCategory, StatsResponse } from '../api/types'
import { useStats } from '../hooks/useStats'
import { useUploadModal } from '../components/shell/upload-modal-context'
import { categoryLabel, formatBytes, formatRelative } from '../lib/format'
import { Button, ErrorState, Skeleton } from '../components/ui'
import { StatusBadge } from '../components/documents/StatusBadge'

type IconType = ComponentType<SVGProps<SVGSVGElement>>

const QUICK_LINKS: Array<{ category: DocumentCategory; icon: IconType }> = [
  { category: 'scouting_report', icon: ClipboardList },
  { category: 'player_evaluation', icon: UserCheck },
  { category: 'game_plan', icon: Target },
  { category: 'playbook', icon: BookOpen },
  { category: 'statistics', icon: BarChart3 },
]

export function DashboardPage() {
  const { data, isPending, isError, refetch } = useStats()
  const { open: openUpload } = useUploadModal()

  return (
    <div className="space-y-8">
      <Hero onUpload={() => openUpload()} showBrowse={!!data && data.total_documents > 0} />

      {isPending ? (
        <StatsSkeleton />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : data.total_documents === 0 ? (
        <Onboarding onUpload={() => openUpload()} />
      ) : (
        <DashboardBody data={data} />
      )}
    </div>
  )
}

function Hero({ onUpload, showBrowse }: { onUpload: () => void; showBrowse: boolean }) {
  return (
    <section className="court-grid overflow-hidden rounded-2xl border border-line bg-paper p-6 md:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-court-600">
        CourtVault AI
      </p>
      <h1 className="mt-2 max-w-2xl text-2xl font-semibold tracking-tight text-ink-900 md:text-3xl">
        Turn basketball documents into searchable intelligence.
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-500">
        Upload scouting reports, playbooks, and film notes. AI extracts, summarizes, and tags
        each one — so the insight you need is a search away.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={onUpload} leftIcon={<UploadCloud className="h-4 w-4" aria-hidden="true" />}>
          Upload documents
        </Button>
        {showBrowse ? (
          <Link
            to="/documents"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 text-sm font-semibold text-ink-900 transition-colors hover:bg-sand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/30"
          >
            Browse vault
          </Link>
        ) : null}
      </div>
    </section>
  )
}

function DashboardBody({ data }: { data: StatsResponse }) {
  return (
    <>
      <QuickLinks data={data} />

      <section aria-labelledby="stats-heading">
        <h2 id="stats-heading" className="sr-only">
          Library statistics
        </h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            icon={FileText}
            label="Documents"
            value={String(data.total_documents)}
            tone="accent"
          />
          <StatCard
            icon={Database}
            label="Storage used"
            value={formatBytes(data.total_storage_bytes)}
            tone="neutral"
          />
          <StatCard
            icon={CheckCircle2}
            label="Completed"
            value={String(data.completed_count)}
            tone="success"
          />
          <StatCard
            icon={Star}
            label="Favorites"
            value={String(data.favorite_count)}
            tone="warning"
          />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-2">
          <ProcessingPanel data={data} />
          <CategoryPanel data={data} />
        </div>
        <div className="lg:col-span-3">
          <RecentUploads data={data} />
        </div>
      </div>
    </>
  )
}

function QuickLinks({ data }: { data: StatsResponse }) {
  return (
    <section aria-labelledby="quick-links-heading">
      <h2 id="quick-links-heading" className="sr-only">
        Jump to a category
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {QUICK_LINKS.map(({ category, icon: Icon }) => {
          const count = data.documents_by_category[category] ?? 0
          return (
            <Link
              key={category}
              to={`/documents?category=${encodeURIComponent(category)}`}
              className="group flex flex-col gap-2 rounded-xl border border-line bg-paper p-3.5 transition-all hover:-translate-y-0.5 hover:border-court-400 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/40"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-court-500/10 text-court-600">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-medium leading-tight text-ink-900">
                {categoryLabel(category)}
              </span>
              <span className="text-xs text-ink-400">
                {count} {count === 1 ? 'document' : 'documents'}
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

const PROCESSING_SEGMENTS: Array<{
  key: 'completed_count' | 'processing_count' | 'failed_count'
  label: string
  bar: string
  dot: string
}> = [
  { key: 'completed_count', label: 'Completed', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  { key: 'processing_count', label: 'Processing', bar: 'bg-sky-500', dot: 'bg-sky-500' },
  { key: 'failed_count', label: 'Failed', bar: 'bg-red-500', dot: 'bg-red-500' },
]

function ProcessingPanel({ data }: { data: StatsResponse }) {
  const total = data.completed_count + data.processing_count + data.failed_count

  return (
    <section
      aria-labelledby="processing-heading"
      className="rounded-2xl border border-line bg-paper p-5"
    >
      <h2 id="processing-heading" className="text-sm font-semibold text-ink-900">
        Processing status
      </h2>

      {total === 0 ? (
        <p className="mt-3 text-sm text-ink-500">No documents have been processed yet.</p>
      ) : (
        <>
          <div
            className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-sand-200"
            role="img"
            aria-label={`${data.completed_count} completed, ${data.processing_count} processing, ${data.failed_count} failed`}
          >
            {PROCESSING_SEGMENTS.map(({ key, bar }) => {
              const value = data[key]
              if (value === 0) return null
              return (
                <div
                  key={key}
                  className={bar}
                  style={{ width: `${(value / total) * 100}%` }}
                />
              )
            })}
          </div>
          <dl className="mt-4 space-y-2">
            {PROCESSING_SEGMENTS.map(({ key, label, dot }) => (
              <div key={key} className="flex items-center justify-between text-sm">
                <dt className="flex items-center gap-2 text-ink-700">
                  <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
                  {label}
                </dt>
                <dd className="font-semibold tabular-nums text-ink-900">{data[key]}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  )
}

function CategoryPanel({ data }: { data: StatsResponse }) {
  const entries = Object.entries(data.documents_by_category)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
  const max = entries.reduce((acc, [, count]) => Math.max(acc, count), 0)

  return (
    <section
      aria-labelledby="categories-heading"
      className="rounded-2xl border border-line bg-paper p-5"
    >
      <h2 id="categories-heading" className="text-sm font-semibold text-ink-900">
        Documents by category
      </h2>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-ink-500">No categorized documents yet.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {entries.map(([category, count]) => (
            <li key={category}>
              <Link
                to={`/documents?category=${encodeURIComponent(category)}`}
                className="block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/40"
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-ink-700">{categoryLabel(category)}</span>
                  <span className="tabular-nums text-ink-500">{count}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand-200">
                  <div
                    className="h-full rounded-full bg-court-500"
                    style={{ width: `${max > 0 ? (count / max) * 100 : 0}%` }}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function RecentUploads({ data }: { data: StatsResponse }) {
  return (
    <section
      aria-labelledby="recent-heading"
      className="flex h-full flex-col rounded-2xl border border-line bg-paper p-5"
    >
      <div className="flex items-center justify-between">
        <h2 id="recent-heading" className="text-sm font-semibold text-ink-900">
          Recent uploads
        </h2>
        <Link
          to="/documents"
          className="inline-flex items-center gap-1 rounded text-xs font-medium text-court-700 hover:text-court-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/40"
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      {data.recent_uploads.length === 0 ? (
        <p className="mt-3 text-sm text-ink-500">No recent uploads.</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {data.recent_uploads.map((doc) => (
            <li key={doc.id}>
              <Link
                to={`/documents/${doc.id}`}
                className="flex items-center gap-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-court-500/40"
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sand-100 text-ink-500">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink-900">
                    {doc.original_filename}
                  </span>
                  <span className="block text-xs text-ink-400">
                    {categoryLabel(doc.category)} · {formatRelative(doc.created_at)}
                  </span>
                </span>
                <StatusBadge status={doc.processing_status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

interface StatCardProps {
  icon: IconType
  label: string
  value: string
  tone: 'accent' | 'neutral' | 'success' | 'warning'
}

const TONE_RING: Record<StatCardProps['tone'], string> = {
  accent: 'bg-court-500/10 text-court-600 ring-court-500/25',
  neutral: 'bg-sand-100 text-ink-500 ring-line',
  success: 'bg-emerald-50 text-emerald-600 ring-emerald-600/20',
  warning: 'bg-amber-50 text-amber-600 ring-amber-600/20',
}

function StatCard({ icon: Icon, label, value, tone }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-line bg-paper p-4">
      <span
        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${TONE_RING[tone]}`}
      >
        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-ink-900">{value}</p>
      <p className="mt-0.5 text-xs font-medium text-ink-500">{label}</p>
    </div>
  )
}

const ONBOARDING_STEPS: Array<{ icon: IconType; title: string; description: string }> = [
  {
    icon: UploadCloud,
    title: 'Upload a basketball document',
    description: 'Drop in scouting reports, playbooks, or film notes — PDF, DOCX, TXT, or Markdown.',
  },
  {
    icon: Sparkles,
    title: 'AI extracts and structures it',
    description: 'Text is pulled from the file and analyzed into a summary, tags, and key entities.',
  },
  {
    icon: FileSearch,
    title: 'Review the summary and intelligence',
    description: 'Open any document to read its AI summary, key takeaways, players, and teams.',
  },
  {
    icon: FolderTree,
    title: 'Search or organize it later',
    description: 'Filter by category, favorite what matters, and file documents into folders.',
  },
]

function Onboarding({ onUpload }: { onUpload: () => void }) {
  return (
    <section
      aria-labelledby="onboarding-heading"
      className="rounded-2xl border border-line bg-paper p-6 md:p-8"
    >
      <h2 id="onboarding-heading" className="text-lg font-semibold text-ink-900">
        Get started in four steps
      </h2>
      <p className="mt-1 text-sm text-ink-500">
        Your library is empty. Here&apos;s how CourtVault turns a raw file into searchable insight.
      </p>

      <ol className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ONBOARDING_STEPS.map((step, index) => (
          <li
            key={step.title}
            className="relative rounded-xl border border-line bg-sand-50 p-4"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-court-500 text-xs font-semibold text-white">
                {index + 1}
              </span>
              <step.icon className="h-4 w-4 text-court-600" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-semibold text-ink-900">{step.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-500">{step.description}</p>
          </li>
        ))}
      </ol>

      <div className="mt-6">
        <Button onClick={onUpload} leftIcon={<UploadCloud className="h-4 w-4" aria-hidden="true" />}>
          Upload your first document
        </Button>
      </div>
    </section>
  )
}

function StatsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-2xl border border-line bg-paper p-4">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <Skeleton className="mt-3 h-7 w-16" />
            <Skeleton className="mt-2 h-3 w-20" />
          </div>
        ))}
      </div>
      <Skeleton className="h-48 w-full rounded-2xl" />
    </div>
  )
}
