import type { CircleId } from '@anvaya/shared'
import { useState } from 'react'
import type { TakingDownPage, useTakingDown } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Link } from '../../../web-grey/src/router'
import { Page } from './page'

type Place = TakingDownPage['places'][number]
export interface Taking {
  page: TakingDownPage
  take: (circleId: CircleId, since: Place['since']) => void
}
export type TakingState = ReturnType<typeof useTakingDown>[0]

interface Props extends Taking {
  /** Whose it is, as they call them. */
  name: string
}

/** One button for each reason that they may, beside "Something is wrong here", and nothing when there is none. */
export function TakingOut({ page, take, name }: Props) {
  const [asked, setAsked] = useState<Place['since'] | null>(null)
  const placesOf = (since: Place['since']) => page.places.filter((place) => place.since === since)
  if (asked && placesOf(asked).length > 0) {
    return (
      <Asked
        places={placesOf(asked)}
        page={page}
        take={take}
        name={name}
        no={() => {
          setAsked(null)
        }}
      />
    )
  }
  return (['child', 'runs'] as const)
    .filter((since) => placesOf(since).length > 0)
    .map((since) => (
      <Open
        key={since}
        since={since}
        open={() => {
          setAsked(since)
        }}
      />
    ))
}

function Open({ since, open }: { since: Place['since']; open: () => void }) {
  const [{ words: copy, langs }] = useLanguage()
  const which = since === 'child' ? 'open' : 'openToRun'
  return (
    <button className="word small" onClick={open} lang={langs.takenDown.take[which]} data-step={`taking.${since}`}>
      {copy.takenDown.take[which]}
    </button>
  )
}

/** Once, and what it does is said before. With several circles they choose one first. */
function Asked({ places, page, take, name, no }: Props & { places: Place[]; no: () => void }) {
  const [{ words: copy, langs }] = useLanguage()
  const [chosen, setChosen] = useState(onlyOne(places))
  // What went wrong with the other way says nothing about this one.
  const [hasTried, setHasTried] = useState(false)
  const words = copy.takenDown.take
  const place = places.find(({ circleId }) => circleId === chosen)
  const isChilds = places[0]?.since === 'child'
  return (
    <section className="plainly" lang={langs.takenDown.take.goes} data-step="taking.sure">
      <h2>{place ? words.title({ circle: place.name }) : isChilds ? words.open : words.openToRun}</h2>
      {places.length > 1 && <Circles places={places} chosen={chosen} choose={setChosen} />}
      <p>{words.goes}</p>
      <p>{isChilds ? words.stays({ name }) : words.staysToRun({ name })}</p>
      <p className="small soft">{words.other}</p>
      <p role="alert">{hasTried && page.trouble && words.trouble[page.trouble]}</p>
      <button
        className="press other"
        disabled={!place || page.doing === 'working'}
        onClick={() => {
          setHasTried(true)
          if (place) take(place.circleId, place.since)
        }}
        data-step="taking.yes"
      >
        {words.yes}
      </button>
      <button className="word" onClick={no} data-step="taking.no">
        {words.no}
      </button>
    </section>
  )
}

const onlyOne = ([first, ...more]: Place[]): CircleId | null => (more.length === 0 ? (first?.circleId ?? null) : null)

interface CirclesProps {
  places: Place[]
  chosen: CircleId | null
  choose: (circleId: CircleId) => void
}
function Circles({ places, chosen, choose }: CirclesProps) {
  return (
    <div className="choices" role="group">
      {places.map(({ circleId, name }) => (
        <button
          key={circleId}
          className="choice"
          aria-pressed={circleId === chosen}
          onClick={() => {
            choose(circleId)
          }}
          data-step="taking.circle"
        >
          {name}
        </button>
      ))}
    </div>
  )
}

/** In place of the thing, which is gone for them there. */
export function IsOut() {
  const [{ words: copy, langs }] = useLanguage()
  const { done } = copy.takenDown.take
  return (
    <Page quiet title={done} heading={<span lang={langs.takenDown.take.done}>{done}</span>}>
      <Link to="/" className="press" data-step="taking.done">
        {copy.sent.done}
      </Link>
    </Page>
  )
}
