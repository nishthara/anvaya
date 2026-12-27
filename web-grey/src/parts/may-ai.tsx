import { useLanguage } from '../copy'
import { wholeDayOf } from '../dates'

interface MayAiProps {
  allowed: boolean | null
  choose: (allowed: boolean) => void
  part?: 'answer' | 'side' | 'say-to' | 'me'
  /** When they answered. */
  since?: string | null
  isOff?: boolean
}

/** Neither is chosen for them. */
export function MayAi({ allowed, choose, part = 'answer', since = null, isOff = false }: MayAiProps) {
  const [{ words: copy, langs }] = useLanguage()
  const { ai, aiNote } = part === 'me' ? copy.me : copy.answer
  const inEnglish = part === 'me' ? langs.me : langs.answer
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
      {allowed !== null && since !== null && (
        <p className="small soft" lang={langs.me.aiSince[allowed ? 'yes' : 'no']} data-step="me.ai-since">
          {copy.me.aiSince[allowed ? 'yes' : 'no']({ day: wholeDayOf(since) })}
        </p>
      )}
    </div>
  )
}
