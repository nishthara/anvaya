import { nameIn } from '../../../web/src/flows'
import type { Home } from '../../../web/src/flows'
import { onDay } from '../../../web-grey/src/dates'
import { Link } from '../../../web-grey/src/router'
import { useWords } from '../copy'
import { Phase } from './lit'

/** Only who it is from, and when. What is in it stays a surprise. */
export function Envelopes({ envelopes, circles }: Pick<Home, 'envelopes' | 'circles'>) {
  const copy = useWords()
  if (envelopes.length === 0) return null
  const members = circles.flatMap((circle) => circle.members)
  return (
    <section className="waits">
      <h2>{copy.envelopes.title}</h2>
      <ul className="stack">
        {envelopes.map(({ id, from, landsOn, forChild }) => (
          <li key={id} className="row" data-step="home.envelope">
            <Phase is="half" />
            <span className="grow">
              <b>{copy.envelopes.from({ name: nameIn(members, from) ?? copy.somebody })}</b>
              <br />
              <span className="soft">
                {copy.envelopes.lands({ day: onDay(landsOn) })}
                {forChild && ` · ${copy.forChild({ name: forChild.name })}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Only while there is one, or it would lead to an empty page. */
export function ToLetters() {
  const copy = useWords()
  return (
    <div className="waits">
      <Link to="/letters" className="row on" data-step="letters.open">
        <Phase is="half" />
        <b>{copy.letters.open}</b>
      </Link>
    </div>
  )
}
