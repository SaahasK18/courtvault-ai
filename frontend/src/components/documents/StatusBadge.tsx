import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'

import type { ProcessingStatus } from '../../api/types'
import { statusMeta } from '../../lib/format'
import { Badge } from '../ui'

const ICONS: Record<ProcessingStatus, ReactNode> = {
  pending: <Clock className="h-3 w-3" aria-hidden="true" />,
  processing: <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />,
  completed: <CheckCircle2 className="h-3 w-3" aria-hidden="true" />,
  failed: <XCircle className="h-3 w-3" aria-hidden="true" />,
}

export function StatusBadge({ status }: { status: string }) {
  const meta = statusMeta(status)
  const icon = ICONS[status as ProcessingStatus]
  return (
    <Badge tone={meta.tone} icon={icon}>
      {meta.label}
    </Badge>
  )
}
