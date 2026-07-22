import { Suspense, lazy, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Brain,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  HelpCircle,
  Loader2,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react'

import { buildDownloadUrl } from '../api/documents'
import type { DocumentDetail, DocumentEntities } from '../api/types'
import {
  useDeleteDocument,
  useDocument,
  useReprocessDocument,
  useUpdateDocument,
} from '../hooks/useDocuments'
import {
  categoryLabel,
  fileTypeLabel,
  formatBytes,
  formatDateTime,
  isExtractionIncomplete,
} from '../lib/format'
import {
  Badge,
  Button,
  ErrorState,
  Menu,
  Modal,
  Skeleton,
  SkeletonText,
  TabPanel,
  Tabs,
  useToast,
} from '../components/ui'
import type { MenuItem, TabItem } from '../components/ui'
import { AskPanel } from '../components/documents/AskPanel'
import { StatusBadge } from '../components/documents/StatusBadge'

// Lazy-loaded so react-markdown / remark-gfm ship in a separate chunk.
const MarkdownView = lazy(() =>
  import('../components/documents/MarkdownView').then((module) => ({
    default: module.MarkdownView,
  })),
)

const TAB_IDS = ['summary', 'markdown', 'text', 'intelligence', 'ask'] as const
type TabId = (typeof TAB_IDS)[number]

const TABS: TabItem[] = [
  { id: 'summary', label: 'Summary', icon: <Sparkles className="h-4 w-4" aria-hidden="true" /> },
  { id: 'markdown', label: 'AI Markdown', icon: <FileCode2 className="h-4 w-4" aria-hidden="true" /> },
  { id: 'text', label: 'Original Text', icon: <FileText className="h-4 w-4" aria-hidden="true" /> },
  { id: 'intelligence', label: 'Intelligence', icon: <Brain className="h-4 w-4" aria-hidden="true" /> },
  { id: 'ask', label: 'Ask', icon: <HelpCircle className="h-4 w-4" aria-hidden="true" /> },
]

const ENTITY_GROUPS: Array<{ key: keyof DocumentEntities; label: string }> = [
  { key: 'players', label: 'Players' },
  { key: 'teams', label: 'Teams' },
  { key: 'coaches', label: 'Coaches' },
  { key: 'competitions', label: 'Competitions' },
  { key: 'basketball_concepts', label: 'Basketball concepts' },
]

const ID_BASE = 'document-detail'

export function DocumentDetailPage() {
  const { documentId } = useParams<{ documentId: string }>()
  const navigate = useNavigate()
  const { data, isPending, isError, refetch } = useDocument(documentId ?? null)
  const updateMutation = useUpdateDocument()
  const reprocessMutation = useReprocessDocument()
  const deleteMutation = useDeleteDocument()
  const toast = useToast()

  const [activeTab, setActiveTab] = useState<TabId>('summary')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const goBack = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/documents')
  }

  const toggleFavorite = () => {
    if (!data) return
    updateMutation.mutate(
      { id: data.id, patch: { is_favorite: !data.is_favorite } },
      {
        onSuccess: (updated) =>
          toast.push({
            tone: 'success',
            title: updated.is_favorite ? 'Added to favorites' : 'Removed from favorites',
          }),
        onError: (error) =>
          toast.push({ tone: 'error', title: 'Could not update', message: error.message }),
      },
    )
  }

  const reprocess = () => {
    if (!data) return
    reprocessMutation.mutate(data.id, {
      onSuccess: () => toast.push({ tone: 'success', title: 'Reprocessing complete' }),
      onError: (error) =>
        toast.push({ tone: 'error', title: 'Reprocess failed', message: error.message }),
    })
  }

  const remove = () => {
    if (!data) return
    deleteMutation.mutate(data.id, {
      onSuccess: () => {
        toast.push({ tone: 'success', title: 'Document deleted' })
        setConfirmDelete(false)
        navigate('/documents')
      },
      onError: (error) => {
        toast.push({ tone: 'error', title: 'Delete failed', message: error.message })
        setConfirmDelete(false)
      },
    })
  }

  const download = () => {
    if (!data) return
    window.open(buildDownloadUrl(data.id), '_blank', 'noopener')
  }

  if (isPending) return <DetailSkeleton onBack={goBack} />

  if (isError || !data) {
    return (
      <div>
        <BackButton onClick={goBack} />
        <div className="mt-6">
          <ErrorState
            title="Couldn't load document"
            message="This document may have been deleted, or the API is unavailable."
            onRetry={() => void refetch()}
          />
        </div>
      </div>
    )
  }

  const menuItems: MenuItem[] = [
    {
      id: 'download',
      label: 'Download original',
      icon: <Download className="h-4 w-4" aria-hidden="true" />,
      onSelect: download,
    },
    {
      id: 'reprocess',
      label: reprocessMutation.isPending ? 'Reprocessing…' : 'Reprocess',
      icon: <RefreshCw className="h-4 w-4" aria-hidden="true" />,
      onSelect: reprocess,
      disabled: reprocessMutation.isPending,
    },
    {
      id: 'delete',
      label: 'Delete',
      icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
      onSelect: () => setConfirmDelete(true),
      danger: true,
    },
  ]

  const isProcessing =
    data.processing_status === 'pending' || data.processing_status === 'processing'

  return (
    <div className="mx-auto max-w-4xl">
      <BackButton onClick={goBack} />

      <header className="mt-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sand-100 text-ink-500">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-ink-900 sm:text-2xl">
                {data.original_filename}
              </h1>
              <p className="mt-1 text-sm text-ink-500">
                {fileTypeLabel(data.extension, data.mime_type)} · {formatBytes(data.size_bytes)} ·
                Added {formatDateTime(data.created_at)}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={data.processing_status} />
                <Badge tone="accent">{categoryLabel(data.category)}</Badge>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="secondary"
              onClick={toggleFavorite}
              disabled={updateMutation.isPending}
              aria-pressed={data.is_favorite}
              leftIcon={
                <Star
                  className={
                    data.is_favorite
                      ? 'h-4 w-4 fill-court-500 text-court-500'
                      : 'h-4 w-4 text-ink-400'
                  }
                  aria-hidden="true"
                />
              }
            >
              {data.is_favorite ? 'Favorited' : 'Favorite'}
            </Button>
            <Menu label="Document actions" items={menuItems} />
          </div>
        </div>
      </header>

      {isProcessing ? (
        <Banner
          tone="info"
          icon={<Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          title="Analyzing this document"
          message="Extraction and AI analysis are running. This page updates automatically when they finish."
        />
      ) : null}

      {data.processing_status === 'failed' ? (
        <Banner
          tone="danger"
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          title="Processing failed"
          message={data.processing_error ?? 'Something went wrong while analyzing this document.'}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={reprocess}
              isLoading={reprocessMutation.isPending}
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Reprocess
            </Button>
          }
        />
      ) : null}

      <div className="mt-6">
        <Tabs
          tabs={TABS}
          value={activeTab}
          onChange={(id) => setActiveTab(id as TabId)}
          idBase={ID_BASE}
          label="Document sections"
        />

        <div className="mt-5">
          <TabPanel idBase={ID_BASE} tabId="summary" active={activeTab === 'summary'}>
            <SummaryTab data={data} isProcessing={isProcessing} />
          </TabPanel>
          <TabPanel idBase={ID_BASE} tabId="markdown" active={activeTab === 'markdown'}>
            <MarkdownTab data={data} onCopy={(text) => void copyText(text, 'Markdown', toast)} />
          </TabPanel>
          <TabPanel idBase={ID_BASE} tabId="text" active={activeTab === 'text'}>
            <OriginalTextTab
              data={data}
              onCopy={(text) => void copyText(text, 'Text', toast)}
            />
          </TabPanel>
          <TabPanel idBase={ID_BASE} tabId="intelligence" active={activeTab === 'intelligence'}>
            <IntelligenceTab data={data} />
          </TabPanel>
          <TabPanel idBase={ID_BASE} tabId="ask" active={activeTab === 'ask'}>
            <AskPanel document={data} />
          </TabPanel>
        </div>
      </div>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete document?"
        description="This permanently removes the original file, generated markdown, and its record. This cannot be undone."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} isLoading={deleteMutation.isPending}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-700">“{data.original_filename}” will be deleted.</p>
      </Modal>
    </div>
  )
}

async function copyText(
  text: string,
  label: string,
  toast: ReturnType<typeof useToast>,
): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    toast.push({ tone: 'success', title: `${label} copied to clipboard` })
  } catch {
    toast.push({
      tone: 'error',
      title: 'Copy failed',
      message: 'Your browser blocked clipboard access.',
    })
  }
}

function SummaryTab({ data, isProcessing }: { data: DocumentDetail; isProcessing: boolean }) {
  const hasContent = Boolean(data.summary) || data.key_takeaways.length > 0

  if (!hasContent) {
    return (
      <EmptyNote>
        {isProcessing
          ? 'A summary will appear here once analysis completes.'
          : 'No summary is available for this document.'}
      </EmptyNote>
    )
  }

  return (
    <div className="space-y-6">
      {data.summary ? (
        <Section title="Summary">
          <p className="text-sm leading-relaxed text-ink-700">{data.summary}</p>
        </Section>
      ) : null}

      {data.key_takeaways.length > 0 ? (
        <Section title="Key takeaways">
          <ul className="space-y-2">
            {data.key_takeaways.map((item, index) => (
              <li key={index} className="flex gap-2.5 text-sm leading-relaxed text-ink-700">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-court-500"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Metadata">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          <Meta term="Type" value={fileTypeLabel(data.extension, data.mime_type)} />
          <Meta term="Size" value={formatBytes(data.size_bytes)} />
          <Meta term="Category" value={categoryLabel(data.category)} />
          <Meta term="Status" value={data.processing_status} />
          <Meta term="Added" value={formatDateTime(data.created_at)} />
          <Meta term="Updated" value={formatDateTime(data.updated_at)} />
        </dl>
      </Section>
    </div>
  )
}

function MarkdownTab({
  data,
  onCopy,
}: {
  data: DocumentDetail
  onCopy: (text: string) => void
}) {
  if (!data.markdown_content) {
    return <EmptyNote>No AI-generated markdown is available for this document yet.</EmptyNote>
  }

  return (
    <div>
      <ContentToolbar>
        <CopyButton onClick={() => onCopy(data.markdown_content ?? '')} label="Copy markdown" />
      </ContentToolbar>
      <div className="mt-3 rounded-xl border border-line bg-paper px-5 py-4">
        <Suspense fallback={<SkeletonText lines={6} />}>
          <MarkdownView content={data.markdown_content} />
        </Suspense>
      </div>
    </div>
  )
}

function OriginalTextTab({
  data,
  onCopy,
}: {
  data: DocumentDetail
  onCopy: (text: string) => void
}) {
  const incomplete = isExtractionIncomplete(data.processing_status, data.extracted_text)

  if (!data.extracted_text || data.extracted_text.trim().length === 0) {
    return (
      <div className="space-y-4">
        <Banner
          tone="warning"
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          title="Extraction incomplete"
          message="No readable text could be extracted from this file. If it's a scanned PDF, it may not contain a text layer."
          inline
        />
      </div>
    )
  }

  return (
    <div>
      {incomplete ? (
        <Banner
          tone="warning"
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          title="Extraction may be incomplete"
          message="Some of this document's text may be missing."
          inline
        />
      ) : null}
      <ContentToolbar>
        <CopyButton onClick={() => onCopy(data.extracted_text ?? '')} label="Copy text" />
      </ContentToolbar>
      <div className="mt-3 rounded-xl border border-line bg-paper px-5 py-4">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink-700">
          {data.extracted_text}
        </p>
      </div>
    </div>
  )
}

function IntelligenceTab({ data }: { data: DocumentDetail }) {
  const groups = ENTITY_GROUPS.map(({ key, label }) => ({
    label,
    values: (data.entities[key] ?? []).filter(Boolean),
  })).filter((group) => group.values.length > 0)

  const hasAnything = Boolean(data.category) || data.tags.length > 0 || groups.length > 0

  if (!hasAnything) {
    return <EmptyNote>No basketball intelligence has been extracted for this document.</EmptyNote>
  }

  return (
    <div className="space-y-6">
      <Section title="Category">
        <Badge tone="accent">{categoryLabel(data.category)}</Badge>
      </Section>

      {data.tags.length > 0 ? (
        <Section title="Tags">
          <div className="flex flex-wrap gap-1.5">
            {data.tags.map((tag) => (
              <Badge key={tag} tone="neutral">
                {tag}
              </Badge>
            ))}
          </div>
        </Section>
      ) : null}

      {groups.map((group) => (
        <Section key={group.label} title={group.label}>
          <div className="flex flex-wrap gap-1.5">
            {group.values.map((value) => (
              <Badge key={value} tone="accent">
                {value}
              </Badge>
            ))}
          </div>
        </Section>
      ))}
    </div>
  )
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      className="-ml-2"
      leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
    >
      Back
    </Button>
  )
}

function CopyButton({ onClick, label }: { onClick: () => void; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => {
        onClick()
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1500)
      }}
      leftIcon={
        copied ? (
          <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )
      }
    >
      {copied ? 'Copied' : label}
    </Button>
  )
}

function ContentToolbar({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-end">{children}</div>
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-ink-400">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Meta({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-400">{term}</dt>
      <dd className="mt-0.5 text-sm font-medium capitalize text-ink-700">{value}</dd>
    </div>
  )
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-sand-50 px-5 py-10 text-center text-sm text-ink-500">
      {children}
    </div>
  )
}

type BannerTone = 'info' | 'danger' | 'warning'

const BANNER_TONES: Record<BannerTone, string> = {
  info: 'border-sky-600/20 bg-sky-50 text-sky-800',
  danger: 'border-red-600/20 bg-red-50 text-red-700',
  warning: 'border-amber-600/20 bg-amber-50 text-amber-800',
}

function Banner({
  tone,
  icon,
  title,
  message,
  action,
  inline,
}: {
  tone: BannerTone
  icon: ReactNode
  title: string
  message: string
  action?: ReactNode
  inline?: boolean
}) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`${inline ? 'mb-4' : 'mt-5'} flex items-start gap-3 rounded-xl border px-4 py-3 ${BANNER_TONES[tone]}`}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-sm opacity-90">{message}</p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

function DetailSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <div className="mx-auto max-w-4xl">
      <BackButton onClick={onBack} />
      <div className="mt-4 flex items-start gap-3">
        <Skeleton className="h-11 w-11 rounded-xl" />
        <div className="flex-1">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="mt-2 h-4 w-1/2" />
          <div className="mt-3 flex gap-2">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        </div>
      </div>
      <Skeleton className="mt-6 h-10 w-full" />
      <div className="mt-6 space-y-3">
        <SkeletonText lines={5} />
      </div>
    </div>
  )
}
