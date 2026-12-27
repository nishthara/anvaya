import type { Turn } from '@anvaya/shared'
import { asRead } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'

type Said = Pick<Turn, 'text' | 'readAloud'>

/** Below something said to them that AI put into their language. */
export function ByAi({ turn }: { turn: Said }) {
  const copy = useWords()
  if (!asRead(turn).isByAi) return null
  return (
    <>
      <p className="small soft" data-step="theirs.by-ai">
        {copy.answer.byAi}
      </p>
      <Original turn={turn} />
    </>
  )
}

/** What was typed, one tap away. */
export function Original({ turn }: { turn: Said }) {
  const [{ words: copy, langs }] = useLanguage()
  const { original } = asRead(turn)
  if (original === null) return null
  return (
    <details className="fold">
      <summary lang={langs.theirWords.original} data-step="theirs.original">
        {copy.theirWords.original}
      </summary>
      <p>{original}</p>
    </details>
  )
}
