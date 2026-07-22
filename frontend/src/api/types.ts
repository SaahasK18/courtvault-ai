/**
 * TypeScript models mirroring the CourtVault backend Pydantic schemas.
 *
 * Response schemas intentionally never include server-only fields such as
 * `file_path`, `markdown_path`, or `stored_filename`, so those are absent here.
 */

export const PROCESSING_STATUSES = [
  'pending',
  'processing',
  'completed',
  'failed',
] as const
export type ProcessingStatus = (typeof PROCESSING_STATUSES)[number]

export const DOCUMENT_CATEGORIES = [
  'scouting_report',
  'game_plan',
  'practice_plan',
  'player_evaluation',
  'team_analysis',
  'statistics',
  'playbook',
  'media_notes',
  'other',
] as const
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number]

export interface DocumentEntities {
  players?: string[]
  teams?: string[]
  coaches?: string[]
  competitions?: string[]
  basketball_concepts?: string[]
  [key: string]: string[] | undefined
}

export interface DocumentRead {
  id: string
  original_filename: string
  mime_type: string
  extension: string
  size_bytes: number
  folder_id: string | null
  summary: string | null
  category: string | null
  tags: string[]
  entities: DocumentEntities
  key_takeaways: string[]
  processing_status: ProcessingStatus
  processing_error: string | null
  is_favorite: boolean
  file_hash: string
  has_markdown: boolean
  created_at: string
  updated_at: string
}

export interface DocumentDetail extends DocumentRead {
  extracted_text: string | null
  markdown_content: string | null
}

export interface AskDocumentResponse {
  /** Concise answer grounded only in the document, or an explicit not-found message. */
  answer: string
  /** False when the document doesn't contain enough information to answer. */
  supported: boolean
  /** Up to 3 short supporting excerpts copied from the document. */
  excerpts: string[]
}

export interface Pagination {
  page: number
  page_size: number
  total_items: number
  total_pages: number
}

export interface DocumentList {
  items: DocumentRead[]
  pagination: Pagination
}

export type UploadItemStatus = 'created' | 'duplicate' | 'rejected'

export interface DocumentUploadItem {
  filename: string
  status: UploadItemStatus
  document: DocumentRead | null
  duplicate_of: string | null
  error: string | null
}

export interface DocumentUploadResponse {
  results: DocumentUploadItem[]
}

export interface DocumentUpdate {
  original_filename?: string
  folder_id?: string | null
  category?: string | null
  is_favorite?: boolean
  tags?: string[]
}

export interface FolderRead {
  id: string
  name: string
  parent_id: string | null
  document_count: number
  created_at: string
  updated_at: string
}

export interface FolderTreeNode {
  id: string
  name: string
  parent_id: string | null
  document_count: number
  created_at: string
  updated_at: string
  children: FolderTreeNode[]
}

export interface FolderTree {
  items: FolderTreeNode[]
}

export interface SearchResultItem {
  document: DocumentRead
  snippet: string | null
}

export interface SearchResponse {
  query: string
  items: SearchResultItem[]
  pagination: Pagination
}

export interface StatsResponse {
  total_documents: number
  total_storage_bytes: number
  completed_count: number
  processing_count: number
  failed_count: number
  favorite_count: number
  documents_by_category: Record<string, number>
  recent_uploads: DocumentRead[]
}

export interface HealthResponse {
  status: string
  app: string
  env: string
  version: string
}

export type SortOrder = 'asc' | 'desc'
export type DocumentSortBy =
  | 'created_at'
  | 'updated_at'
  | 'original_filename'
  | 'size_bytes'
