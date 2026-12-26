import type { useChildPhones } from '../../../web/src/flows'
import { atTime } from '../../../web-grey/src/dates'
import { useLanguage } from '../copy'

/** For a parent, on another phone than the one in the child's hand. Mostly there is nothing to say. */
export function OpenPhones({
  name,
  phones: [state, flow],
}: {
  name: string
  phones: ReturnType<typeof useChildPhones>
}) {
  const [{ words, langs }] = useLanguage()
  if (state.show !== 'ready') return null
  const { openOn, isBusy, isEnded, trouble } = state.data
  const [copy, lang] = [words.phones, langs.phones]
  return (
    <>
      <p role="status" lang={lang.ended}>
        {isEnded && <span data-step="child.view-ended">{copy.ended}</span>}
      </p>
      {openOn.length > 0 && (
        <section className="plainly" data-step="child.phones">
          <h2 lang={lang.title}>{copy.title({ name })}</h2>
          {openOn.map(({ until }, at) => (
            <p key={at} lang={until === null ? lang.noLimit : lang.until}>
              {until === null ? copy.noLimit : copy.until({ time: atTime(until) })}
            </p>
          ))}
          <p lang={lang.means}>{copy.means}</p>
          <p role="alert" lang={trouble ? lang.trouble[trouble] : undefined}>
            {trouble && copy.trouble[trouble]}
          </p>
          <button
            className="press"
            disabled={isBusy}
            onClick={() => void flow.end()}
            lang={lang.end}
            data-step="child.end-view"
          >
            {copy.end}
          </button>
        </section>
      )}
    </>
  )
}
