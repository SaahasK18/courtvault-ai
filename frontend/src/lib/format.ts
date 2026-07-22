import type { BadgeTone } from '../components/ui/Badge'
import type { DocumentCategory, ProcessingStatus } from '../api/types'

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  const rounded = value >= 100 || exponent === 0 ? Math.round(value) : Math.round(value * 10) / 10
  return `${rounded} ${units[exponent]}`
}

export function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatRelative(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const diffMs = Date.now() - date.getTime()
  const diffSec = Math.round(diffMs / 1000)
  const ranges: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
  ]
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  for (const [unit, seconds] of ranges) {
    if (Math.abs(diffSec) >= seconds) {
      return rtf.format(-Math.round(diffSec / seconds), unit)
    }
  }
  return 'just now'
}

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  scouting_report: 'Scouting Report',
  game_plan: 'Game Plan',
  practice_plan: 'Practice Plan',
  player_evaluation: 'Player Evaluation',
  team_analysis: 'Team Analysis',
  statistics: 'Statistics',
  playbook: 'Playbook',
  media_notes: 'Media Notes',
  other: 'Other',
}

export function categoryLabel(value: string | null): string {
  if (!value) return 'Uncategorized'
  return CATEGORY_LABELS[value as DocumentCategory] ?? value
}

interface StatusMeta {
  label: string
  tone: BadgeTone
}

export const STATUS_META: Record<ProcessingStatus, StatusMeta> = {
  pending: { label: 'Queued', tone: 'neutral' },
  processing: { label: 'Processing', tone: 'info' },
  completed: { label: 'Completed', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
}

export function statusMeta(status: string): StatusMeta {
  return STATUS_META[status as ProcessingStatus] ?? { label: status, tone: 'neutral' }
}

/**
 * Heuristic for surfacing an "extraction may be incomplete" warning. The
 * backend treats extraction as all-or-nothing, so we flag a completed document
 * whose extracted text is missing or empty.
 */
export function isExtractionIncomplete(
  status: ProcessingStatus,
  extractedText: string | null,
): boolean {
  if (status !== 'completed') return false
  return !extractedText || extractedText.trim().length === 0
}

/** Short, human file-type label (e.g. "PDF", "DOCX") derived from a document. */
export function fileTypeLabel(extension: string, mimeType?: string): string {
  const ext = extension.replace(/^\./, '').trim()
  if (ext) return ext.toUpperCase()
  if (mimeType) {
    const subtype = mimeType.split('/')[1]
    if (subtype) return subtype.toUpperCase()
  }
  return 'FILE'
}
