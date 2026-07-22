import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FileSearch, FolderOpen, Inbox, UploadCloud } from 'lucide-react'

import type {
  DocumentRead,
  DocumentSortBy,
  Pagination as PaginationMeta,
  ProcessingStatus,
  SortOrder,
} from '../../api/types'
import { useDocuments } from '../../hooks/useDocuments'
import { useFolders } from '../../hooks/useFolders'
import { useSearch } from '../../hooks/useSearch'
import { folderPath } from '../../lib/folders'
import { useUploadModal } from '../shell/upload-modal-context'
import { Button, EmptyState, ErrorState, Skeleton } from '../ui'
import { Breadcrumbs } from './Breadcrumbs'
import type { Crumb } from './Breadcrumbs'
import { DocumentCard } from './DocumentCard'
import { DocumentListRow } from './DocumentListRow'
import { FilterBar } from './FilterBar'
import type { SortValue } from './FilterBar'
import { FolderTreePane } from './FolderTreePane'
import { Pagination } from './Pagination'
import type { DocumentView } from './ViewToggle'

const PAGE_SIZE = 12

interface DocumentsExplorerProps {
  title: string
  description?: string
  lockFavorites?: boolean
  showFolderPane?: boolean
}

interface NormalizedResult {
  items: Array<{ document: DocumentRead; snippet: string | null }>
  pagination: PaginationMeta | null
  isPending: boolean
  isError: boolean
  refetch: () => void
}

export function DocumentsExplorer({
  title,
  description,
  lockFavorites = false,
  showFolderPane = false,
}: DocumentsExplorerProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { open: openUpload } = useUploadModal()
  const { data: folderData } = useFolders()

  const q = searchParams.get('q')?.trim() ?? ''
  const page = Math.max(1, Number(searchParams.get('page') ?? '1') || 1)
  const sort = (searchParams.get('sort') as SortValue | null) ?? 'created_at:desc'
  const status = searchParams.get('status') ?? ''
  const category = searchParams.get('category') ?? ''
  const favorite = lockFavorites || searchParams.get('fav') === '1'
  const folderId = showFolderPane ? searchParams.get('folder') : null
  const view = (searchParams.get('view') as DocumentView | null) ?? 'grid'
  const isSearching = q.length > 0

  const openDocument = (id: string) => navigate(`/documents/${id}`)

  const [sortBy, sortOrder] = sort.split(':') as [DocumentSortBy, SortOrder]

  const updateParams = (updates: Record<string, string | null>, resetPage = true) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(updates)) {
          if (value === null || value === '') next.delete(key)
          else next.set(key, value)
        }
        if (resetPage && !('page' in updates)) next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  const listQuery = useDocuments(
    {
      page,
      page_size: PAGE_SIZE,
      favorite: favorite ? true : null,
      folder_id: folderId,
      category: category || null,
      status: (status || null) as ProcessingStatus | null,
      sort_by: sortBy,
      sort_order: sortOrder,
    },
    !isSearching,
  )

  const searchQuery = useSearch(
    {
      q,
      page,
      page_size: PAGE_SIZE,
      favorite: favorite ? true : null,
      folder_id: folderId,
      category: category || null,
      status: (status || null) as ProcessingStatus | null,
    },
    isSearching,
  )

  const result: NormalizedResult = useMemo(() => {
    if (isSearching) {
      return {
        items: (searchQuery.data?.items ?? []).map((hit) => ({
          document: hit.document,
          snippet: hit.snippet,
        })),
        pagination: searchQuery.data?.pagination ?? null,
        isPending: searchQuery.isPending,
        isError: searchQuery.isError,
        refetch: () => void searchQuery.refetch(),
      }
    }
    return {
      items: (listQuery.data?.items ?? []).map((document) => ({ document, snippet: null })),
      pagination: listQuery.data?.pagination ?? null,
      isPending: listQuery.isPending,
      isError: listQuery.isError,
      refetch: () => void listQuery.refetch(),
    }
  }, [isSearching, searchQuery, listQuery])

  const totalItems = result.pagination?.total_items ?? 0
  const hasFilters = Boolean(category || status || favorite)

  const crumbs: Crumb[] = []
  if (showFolderPane) {
    crumbs.push({ label: 'All documents', onSelect: () => updateParams({ folder: null }) })
    if (folderId && folderData) {
      for (const node of folderPath(folderData.items, folderId)) {
        crumbs.push({ label: node.name, onSelect: () => updateParams({ folder: node.id }) })
      }
    }
  }

  const header = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {showFolderPane && crumbs.length > 1 ? (
          <div className="mb-1.5">
            <Breadcrumbs items={crumbs} />
          </div>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{title}</h1>
        <p className="mt-1 text-sm text-ink-500">
          {isSearching ? (
            <>
              Results for <span className="font-medium text-ink-700">“{q}”</span>
              {result.pagination ? ` · ${totalItems} found` : ''}
            </>
          ) : (
            description ?? `${totalItems} document${totalItems === 1 ? '' : 's'}`
          )}
        </p>
      </div>
      <Button
        onClick={() => openUpload(folderId ?? null)}
        leftIcon={<UploadCloud className="h-4 w-4" aria-hidden="true" />}
      >
        Upload
      </Button>
    </div>
  )

  const body = (
    <>
      <div className="mt-5">
        <FilterBar
          category={category}
          onCategory={(value) => updateParams({ category: value })}
          status={status}
          onStatus={(value) => updateParams({ status: value })}
          favorite={favorite}
          onToggleFavorite={(value) => updateParams({ fav: value ? '1' : null })}
          showFavoriteToggle={!lockFavorites}
          sort={sort}
          onSort={(value) => updateParams({ sort: value }, false)}
          showSort={!isSearching}
          view={view}
          onView={(value) => updateParams({ view: value }, false)}
        />
      </div>

      <div className="mt-5">
        {result.isPending ? (
          <LoadingState view={view} />
        ) : result.isError ? (
          <ErrorState onRetry={result.refetch} />
        ) : result.items.length === 0 ? (
          <ExplorerEmptyState
            isSearching={isSearching}
            hasFilters={hasFilters}
            inFolder={Boolean(folderId)}
            onClearFilters={() =>
              updateParams({ category: null, status: null, fav: null, q: null })
            }
            onUpload={() => openUpload(folderId ?? null)}
          />
        ) : view === 'grid' ? (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {result.items.map(({ document, snippet }) => (
              <li key={document.id}>
                <DocumentCard document={document} snippet={snippet} onSelect={openDocument} />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-2">
            {result.items.map(({ document, snippet }) => (
              <li key={document.id}>
                <DocumentListRow document={document} snippet={snippet} onSelect={openDocument} />
              </li>
            ))}
          </ul>
        )}

        {result.pagination && result.items.length > 0 ? (
          <Pagination
            pagination={result.pagination}
            onPageChange={(nextPage) => updateParams({ page: String(nextPage) }, false)}
          />
        ) : null}
      </div>
    </>
  )

  return (
    <div>
      {showFolderPane ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[248px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-24 rounded-2xl border border-line bg-paper p-3">
              <FolderTreePane
                selectedFolderId={folderId}
                onSelectFolder={(id) => updateParams({ folder: id })}
              />
            </div>
          </aside>
          <div className="min-w-0">
            {header}
            {body}
          </div>
        </div>
      ) : (
        <div>
          {header}
          {body}
        </div>
      )}
    </div>
  )
}

function ExplorerEmptyState({
  isSearching,
  hasFilters,
  inFolder,
  onClearFilters,
  onUpload,
}: {
  isSearching: boolean
  hasFilters: boolean
  inFolder: boolean
  onClearFilters: () => void
  onUpload: () => void
}) {
  if (isSearching || hasFilters) {
    return (
      <EmptyState
        icon={FileSearch}
        title="No matching documents"
        description="Try a different search term or clear the active filters."
        action={
          <Button variant="secondary" onClick={onClearFilters}>
            Clear filters
          </Button>
        }
      />
    )
  }
  if (inFolder) {
    return (
      <EmptyState
        icon={Inbox}
        title="This folder is empty"
        description="Upload documents here, or move existing documents into this folder."
        action={<Button onClick={onUpload}>Upload to this folder</Button>}
      />
    )
  }
  return (
    <EmptyState
      icon={FolderOpen}
      title="No documents yet"
      description="Upload scouting reports, playbooks, or notes to get started."
      action={<Button onClick={onUpload}>Upload documents</Button>}
    />
  )
}

function LoadingState({ view }: { view: DocumentView }) {
  if (view === 'list') {
    return (
      <ul className="space-y-2" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, index) => (
          <li key={index}>
            <Skeleton className="h-16 w-full rounded-xl" />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <li key={index} className="rounded-xl border border-line bg-paper p-4">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <Skeleton className="mt-3 h-4 w-3/4" />
          <Skeleton className="mt-2 h-3 w-full" />
          <Skeleton className="mt-1.5 h-3 w-2/3" />
          <div className="mt-3 flex gap-1.5">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
        </li>
      ))}
    </ul>
  )
}
