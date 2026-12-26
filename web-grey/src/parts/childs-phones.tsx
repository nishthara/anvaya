import type { Child } from '@anvaya/shared'
import type { useChildPhones } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { atTime } from '../dates'

interface ChildsPhonesProps {
  child: Child
  phones: ReturnType<typeof useChildPhones>
}

/** For a parent who holds another phone. Only their own phones, and nothing at all while there is none. */
export function ChildsPhones({ child: { name }, phones: [state, flow] }: ChildsPhonesProps) {
  const [{ words, langs }] = useLanguage()
  const [copy, lang] = [words.phones, langs.phones]
  if (state.show !== 'ready') return null
  const { openOn, isBusy, isEnded, trouble } = state.data
  return (
    <>
      {/* There before it says anything, or a screen reader may miss it. */}
      <div role="status">
        {isEnded && (
          <p className="card" lang={lang.ended} data-step="child.view-ended">
            {copy.ended}
          </p>
        )}
      </div>
      {!isEnded && openOn.length > 0 && (
        <section className="card outlined" data-step="child.phones">
          <h2 lang={lang.title}>{copy.title({ name })}</h2>
          {openOn.map(({ until }, n) => (
            <p key={n} lang={until === null ? lang.noLimit : lang.until}>
              {until === null ? copy.noLimit : copy.until({ time: atTime(until) })}
            </p>
          ))}
          <button
            className="big"
            disabled={isBusy}
            onClick={() => void flow.end()}
            lang={lang.end}
            data-step="child.end-view"
          >
            {copy.end}
          </button>
          <p className="small soft" lang={lang.means}>
            {copy.means}
          </p>
          <p role="alert" lang={trouble ? lang.trouble[trouble] : undefined}>
            {trouble && copy.trouble[trouble]}
          </p>
        </section>
      )}
    </>
  )
}
