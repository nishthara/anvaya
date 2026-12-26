import { useState } from 'react'
import type { ReactNode } from 'react'
import { useLanguage } from '../copy'
import type { PageState } from '../../../web/src/flows'

/** A part of a page that asks for what is in it only once somebody opens it. */
export function Opens({ title, step, children }: { title: string; step: string; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <details
      className="fold"
      open={isOpen}
      onToggle={(event) => {
        setIsOpen(event.currentTarget.open)
      }}
    >
      <summary data-step={step}>{title}</summary>
      {isOpen && <div className="stack">{children}</div>}
    </details>
  )
}

/** Instead of a part that didn't come. The rest of the page stays as it is. */
export function PartNotNow({ show, again }: { show: Exclude<PageState<never>['show'], 'ready'>; again: () => void }) {
  const [{ words: copy, langs }] = useLanguage()
  if (show === 'loading') return <p role="status">{copy.loading}</p>
  if (show === 'signed_out') return <p role="alert">{copy.children.trouble.signed_out}</p>
  const why = show === 'offline' ? 'offline' : 'failed'
  return (
    <div className="stack">
      <p role="alert" lang={langs.trouble[why].text}>
        {copy.trouble[why].text}
      </p>
      <button className="press other" onClick={again} data-step="child.again">
        {copy.tryAgain}
      </button>
    </div>
  )
}
