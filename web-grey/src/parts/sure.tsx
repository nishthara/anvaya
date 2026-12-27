import { useState } from 'react'
import type { ReactNode } from 'react'
import { offWhile } from '../../../web/src/flows'

interface SureProps {
  open: string
  title: string
  text: string
  /** After the text. */
  more?: ReactNode
  yes: string
  no: string
  lang: string | undefined
  isWorking: boolean
  isResting?: boolean
  act: () => void
  steps: { open: string; yes: string }
}

/** A button that asks once more, and says before what it does. */
export function Sure({ open, title, text, more, yes, no, lang, isWorking, isResting = false, act, steps }: SureProps) {
  const [isAsking, setIsAsking] = useState(false)
  const turn = () => {
    setIsAsking(!isAsking)
  }
  if (!isAsking) {
    return (
      <button
        className="plain"
        {...offWhile({ isWorking: false, isResting })}
        onClick={turn}
        lang={lang}
        data-step={steps.open}
      >
        {open}
      </button>
    )
  }
  return (
    <div role="group" aria-label={title} className="card outlined" lang={lang}>
      <b>{title}</b>
      <p>{text}</p>
      {more}
      <button className="big" {...offWhile({ isWorking, isResting })} onClick={act} data-step={steps.yes}>
        {yes}
      </button>
      <button className="plain" onClick={turn}>
        {no}
      </button>
    </div>
  )
}
