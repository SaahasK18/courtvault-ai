import { cn } from '../../lib/cn'

interface BrandMarkProps {
  className?: string
}

/**
 * Abstract half-court glyph — center line, key, and arc. Purpose-built for
 * CourtVault; not derived from any league or company mark.
 */
export function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('h-full w-full', className)}
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" className="stroke-current" strokeWidth="1.5" />
      <path d="M12 3v18" className="stroke-current" strokeWidth="1.3" opacity="0.55" />
      <path
        d="M12 6a6 6 0 0 1 0 12"
        className="stroke-current"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <rect x="2.5" y="8.5" width="4.5" height="7" className="stroke-current" strokeWidth="1.2" opacity="0.7" />
    </svg>
  )
}
