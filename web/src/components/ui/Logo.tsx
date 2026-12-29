interface LogoProps {
  size?: number
  showWordmark?: boolean
}

export function Logo({ size = 32, showWordmark = false }: LogoProps) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <svg viewBox="0 0 34 34" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0 }}>
        <path d="M17 33C3 28-2 12 7 2 17 6 21 20 17 33z" fill="#bf5e34" />
        <path d="M17 33C13 20 17 6 27 2 36 12 31 28 17 33z" fill="#276352" />
      </svg>
      {showWordmark && (
        <span
          style={{
            fontFamily: 'Georgia, serif',
            fontSize: size * 0.6,
            fontWeight: 600,
            color: 'var(--ink)',
            letterSpacing: '0.02em',
          }}
        >
          Anvaya
        </span>
      )}
    </span>
  )
}
