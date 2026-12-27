import type { Child } from '@anvaya/shared'
import { useState } from 'react'
import { TimeLimit, useHandOver } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Link } from '../router'
import { cameFrom } from '../way-back'

/** Before a parent gives the phone away, they know how they get it back. */
export function GiveThePhone({ child: { id, name } }: { child: Child }) {
  const [{ words: copy, langs }] = useLanguage()
  const [{ chosen, isBusy, trouble }, flow] = useHandOver(id)
  const [isAsking, setIsAsking] = useState(false)
  const ask = (asks: boolean) => () => {
    setIsAsking(asks)
  }
  if (!isAsking) {
    return (
      <button className="big" onClick={ask(true)} data-step="child.hand-over">
        {copy.view.give({ name })}
      </button>
    )
  }
  const { title, text, yes, no, ways } = copy.view.before
  return (
    <section className="card">
      <h2>{title({ name })}</h2>
      <p lang={langs.view.before.text}>{text({ name })}</p>
      {trouble !== 'way_in_needed' && <HowLong chosen={chosen} choose={flow.choose} />}
      <p role="alert" lang={trouble ? langs.view.trouble[trouble] : undefined}>
        {trouble && copy.view.trouble[trouble]}
      </p>
      {trouble === 'way_in_needed' && (
        <Link to={cameFrom('/me/ways-in', `/children/${id}`)} className="big" data-step="me.ways-in">
          {ways}
        </Link>
      )}
      {/* Also before a time is chosen. What they chose last comes late, and would put it where "Not now" was. */}
      {trouble !== 'way_in_needed' && (
        <button
          className="big"
          disabled={isBusy || chosen === null}
          onClick={() => void flow.give()}
          data-step="view.open"
        >
          {yes}
        </button>
      )}
      <button className="plain" onClick={ask(false)}>
        {no}
      </button>
    </section>
  )
}

/** Nothing is chosen for them the first time. */
function HowLong({ chosen, choose }: { chosen: TimeLimit | null; choose: (limit: TimeLimit) => void }) {
  const [{ words, langs }] = useLanguage()
  const { howLong: copy } = words.view.before
  const { howLong: lang } = langs.view.before
  return (
    <div role="group" aria-label={copy.title} className="col">
      <h3 lang={lang.title}>{copy.title}</h3>
      <div className="chips">
        {TimeLimit.options.map((limit) => (
          <button
            key={limit}
            className="chip"
            aria-pressed={chosen === limit}
            onClick={() => {
              choose(limit)
            }}
            lang={lang.limits[limit]}
            data-step="view.limit"
          >
            {copy.limits[limit]}
          </button>
        ))}
      </div>
      <p className="small soft" lang={lang.means}>
        {copy.means}
      </p>
    </div>
  )
}
