import type { ReactNode } from 'react'
import { Logo } from '../ui/Logo'

interface PageFrameProps {
  /** Shown in the content area. */
  children: ReactNode
  /** An optional illustration or background for the left panel (desktop) / top (mobile). */
  picture?: ReactNode
  /** Set to 'ta' or 'hi' on pages where the primary language is Tamil or Hindi. */
  lang?: string
}

export function PageFrame({ children, picture, lang }: PageFrameProps) {
  return (
    <div className="page" lang={lang}>
      <header className="page-bar">
        <a className="page-bar-name" href="/" aria-label="Anvaya home">
          <Logo size={28} showWordmark />
        </a>
      </header>
      <div className="page-body">
        {picture !== undefined && <div className="page-picture">{picture}</div>}
        <main className="page-panel">{children}</main>
      </div>
    </div>
  )
}
