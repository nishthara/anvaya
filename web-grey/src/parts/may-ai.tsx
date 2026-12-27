import { useLanguage } from '../copy'

interface MayAiProps {
  allowed: boolean | null
  choose: (allowed: boolean) => void
  part?: 'answer' | 'side' | 'say-to' | 'me' | 'talking'
  isOff?: boolean
}

/** Neither is chosen for them. */
export function MayAi({ allowed, choose, part = 'answer', isOff = false }: MayAiProps) {
  const [{ words: copy, langs }] = useLanguage()
  /** About everything they say, and not only one answer. */
  const isTheirs = part === 'me' || part === 'talking'
  const { ai, aiNote } = isTheirs ? copy.me : copy.answer
  const inEnglish = isTheirs ? langs.me : langs.answer
  return (
    <div role="group" aria-labelledby="may-ai" className="card">
      <b id="may-ai" lang={inEnglish.ai}>
        {ai}
      </b>
      <p className="small" lang={inEnglish.aiNote}>
        {aiNote}
      </p>
      <div className="yes-or-no">
        {[true, false].map((answer) => (
          <button
            key={String(answer)}
            aria-pressed={allowed === answer}
            disabled={isOff}
            className="chip"
            onClick={() => {
              choose(answer)
            }}
            lang={answer ? langs.answer.yes : langs.answer.no}
            data-step={`${part}.${answer ? 'ai-yes' : 'ai-no'}`}
          >
            {answer ? copy.answer.yes : copy.answer.no}
          </button>
        ))}
      </div>
    </div>
  )
}
