import { Badge } from '../ui'

interface TagListProps {
  tags: string[]
  max?: number
}

/** Compact tag chips with an overflow indicator. */
export function TagList({ tags, max = 3 }: TagListProps) {
  if (tags.length === 0) return null
  const visible = tags.slice(0, max)
  const overflow = tags.length - visible.length

  return (
    <div className="flex flex-wrap items-center gap-1">
      {visible.map((tag) => (
        <span
          key={tag}
          className="inline-flex max-w-[10rem] truncate rounded bg-sand-100 px-1.5 py-0.5 text-[11px] font-medium text-ink-600"
          title={tag}
        >
          {tag}
        </span>
      ))}
      {overflow > 0 ? (
        <Badge tone="neutral" className="px-1.5 py-0">
          +{overflow}
        </Badge>
      ) : null}
    </div>
  )
}
