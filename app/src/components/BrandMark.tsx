/**
 * The site mark: Tori's head reduced to three flat shapes, a persimmon head with two ears and
 * round reading glasses in cocoa linework (the picture-book world's one kind of line).
 * In the exam register it turns to ink (tokens.css sets --mark-*), so the hall stays quiet.
 * Decorative: the link around it carries the name.
 */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className ? `brand-mark ${className}` : 'brand-mark'}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6.2 11.6 7.4 3.8c.1-.7.9-1 1.4-.5l5 4.6z" fill="var(--mark-ear, var(--persimmon-deep))" />
      <path d="M25.8 11.6 24.6 3.8c-.1-.7-.9-1-1.4-.5l-5 4.6z" fill="var(--mark-ear, var(--persimmon-deep))" />
      <circle cx="16" cy="18.5" r="12" fill="var(--mark-face, var(--persimmon))" />
      <g fill="none" stroke="var(--mark-line, var(--cocoa-deep))" strokeWidth="1.9" strokeLinecap="round">
        <circle cx="11.2" cy="18.6" r="4.1" />
        <circle cx="20.8" cy="18.6" r="4.1" />
        <path d="M15.3 18.1c.45-.5 .9-.7 1.35-.7" />
      </g>
      <circle cx="11.9" cy="19.2" r="1.15" fill="var(--mark-line, var(--cocoa-deep))" />
      <circle cx="21.5" cy="19.2" r="1.15" fill="var(--mark-line, var(--cocoa-deep))" />
    </svg>
  )
}
