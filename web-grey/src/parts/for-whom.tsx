import { isWithAi, MORNING, nobodyIn } from '../../../web/src/flows'
import type { When as Chosen } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import type { PostingFlow, Writing } from '../screens/post'
import { Choice, Field } from './fields'

/** Their circles, or only themselves. Nothing is chosen before they choose. */
export function ForWhom({ state, flow }: { state: Writing; flow: PostingFlow }) {
  const [{ words: copy, langs }] = useLanguage()
  const { circles, chosen, onlyMe, sentTo, when } = state
  return (
    <div role="group" aria-label={copy.post.circles} className="col">
      <h2>{copy.post.circles}</h2>
      <div className="chips">
        {circles.map(({ id, name }) => (
          <button
            key={id}
            className="chip"
            aria-pressed={chosen.includes(id)}
            disabled={sentTo.includes(id)}
            onClick={() => {
              flow.choose(id)
            }}
            data-step="post.circle"
          >
            {name}
          </button>
        ))}
        <button
          className="chip"
          lang={langs.post.onlyMe.name}
          aria-pressed={onlyMe}
          // Some have it as a letter already.
          disabled={sentTo.length > 0}
          onClick={flow.keepForMe}
          data-step="post.only-me"
        >
          {copy.post.onlyMe.name}
        </button>
      </div>
      {onlyMe && (
        <p className="small soft" lang={langs.memory.forYou} data-step="post.for-me">
          {copy.memory.forYou}
        </p>
      )}
      {circles.length === 0 && !onlyMe && <p className="small soft">{copy.post.nobody.text}</p>}
      {when.is !== 'now' && isWithAi(state) && <p className="small soft">{copy.post.onlyOne}</p>}
    </div>
  )
}

export function When({ state, choose }: { state: Writing; choose: (when: Chosen) => void }) {
  const { when, sentTo, forChild } = state
  const [{ words: copy, langs, tag }] = useLanguage()
  const now =
    forChild === null
      ? { words: copy.post.now, lang: langs.post.now.note }
      : { words: { ...copy.post.now, note: copy.post.nowForChild }, lang: langs.post.nowForChild }
  const ways = [
    { is: 'now', ...now, step: 'post.when-now' },
    { is: 'slow_post', words: copy.post.slow, lang: langs.post.slow.note, step: 'post.when-slow' },
    { is: 'day', words: copy.post.day, lang: langs.post.day.note, step: 'post.when-day' },
  ] as const
  return (
    <div role="group" aria-label={copy.post.when} className="col">
      <h2>{copy.post.when}</h2>
      {ways.map(({ is, words, lang, step }) => (
        <button
          key={is}
          className="card outlined option"
          aria-pressed={when.is === is}
          // Some have it as a letter already, so the others get one too.
          disabled={is === 'now' && sentTo.length > 0}
          onClick={() => {
            if (when.is !== is) choose(is === 'day' ? { is, day: '' } : { is })
          }}
          data-step={step}
        >
          <b>{words.name}</b>
          <span className="small soft" lang={lang}>
            {words.note}
          </span>
        </button>
      ))}
      <NobodyYet state={state} />
      {when.is === 'day' && (
        <>
          <Field
            label={copy.post.whichDay}
            type="date"
            value={when.day}
            change={(day) => {
              choose({ ...when, day })
            }}
            step="post.day"
          />
          <Choice
            label={copy.post.whichHour}
            value={String(when.hour ?? MORNING)}
            options={hoursIn(tag)}
            change={(hour) => {
              choose({ ...when, hour: Number(hour) })
            }}
            step="post.hour"
          />
          <p className="small soft">{copy.post.yourHour}</p>
        </>
      )}
    </div>
  )
}

/** A letter needs somebody who can open it. Said before they send it, beside the choice. */
function NobodyYet({ state }: { state: Writing }) {
  const [{ words: copy, langs }] = useLanguage()
  const nobody = nobodyIn(state)
  if (nobody.length === 0) return null
  if (nobody.length === state.chosen.length) {
    const which = nobody.length === 1 ? 'one' : 'more'
    return (
      <p role="status" lang={langs.toOne.nobodyYet[which]} data-step="post.nobody-yet">
        {copy.toOne.nobodyYet[which]}
      </p>
    )
  }
  const names = state.circles.filter(({ id }) => nobody.includes(id)).map(({ name }) => name)
  return (
    <p role="status" lang={langs.toOne.notThereYet} data-step="post.nobody-yet">
      {copy.toOne.notThereYet({ names })}
    </p>
  )
}

/** Such as 9 am, or 09:00, as one says it in that language. */
function hoursIn(tag: string): { value: string; name: string }[] {
  const name = new Intl.DateTimeFormat(tag, { hour: 'numeric', minute: '2-digit' })
  // A day on which no clock is changed.
  return Array.from({ length: 24 }, (_, hour) => ({
    value: String(hour),
    name: name.format(new Date(2027, 0, 1, hour)),
  }))
}
