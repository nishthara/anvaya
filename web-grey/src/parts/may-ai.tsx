import { useLanguage } from '../copy'
import { wholeDayOf } from '../dates'

interface MayAiProps {
  allowed: boolean | null
  choose: (allowed: boolean) => void
  part?: 'answer' | 'side' | 'say-to' | 'me' | 'talking'
  /** When they answered. */
  since?: string | null
  isOff?: boolean
}

/** Neither is chosen for them. */
export function MayAi({ allowed, choose, part = 'answer', since = null, isOff = false }: MayAiProps) {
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
      {allowed !== null && since !== null && <Since answer={allowed ? 'yes' : 'no'} since={since} />}
    </div>
  )
}

function Since({ answer, since }: { answer: 'yes' | 'no'; since: string }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <p className="small soft" lang={langs.me.aiSince[answer]} data-step="me.ai-since">
      {copy.me.aiSince[answer]({ day: wholeDayOf(since) })}
    </p>
  )
}
