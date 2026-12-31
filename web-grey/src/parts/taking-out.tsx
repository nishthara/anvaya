import type { CanBeTakenDown, CircleId } from '@anvaya/shared'
import { useState } from 'react'
import type { TakingDownPage, useTakingDown } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Link } from '../router'
import { Page } from './page'
import { reportOf } from './something-wrong'
import { Why } from './why'
import type { Reason } from './why'

type Place = TakingDownPage['places'][number]
export interface Taking {
  page: TakingDownPage
  /** `isUnsafe`: they said so on this page. It only says what the page offers afterwards. */
  take: (circleId: CircleId, since: Place['since'], isUnsafe: boolean) => void
}
export type TakingState = ReturnType<typeof useTakingDown>[0]

interface Props extends Taking {
  /** Whose it is, as they call them. */
  name: string
  /** Then it is only hidden there. */
  isStory?: boolean
  /** All of a question, or of an answer or a side, goes with its photos. A parent reads that before. */
  allOf?: 'question' | 'answer' | undefined
}

/** One button for each reason that they may, beside "Something is wrong here", and nothing when there is none. */
export function TakingOut({ page, take, name, isStory = false, allOf }: Props) {
  const [asked, setAsked] = useState<Place['since'] | null>(null)
  const placesOf = (since: Place['since']) => page.places.filter((place) => place.since === since)
  if (asked && placesOf(asked).length > 0) {
    return (
      <Asked
        places={placesOf(asked)}
        page={page}
        take={take}
        name={name}
        isStory={isStory}
        allOf={allOf}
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
        isStory={isStory}
        open={() => {
          setAsked(since)
        }}
      />
    ))
}

function Open({ since, isStory, open }: { since: Place['since']; isStory: boolean; open: () => void }) {
  const [{ words: copy, langs }] = useLanguage()
  const which = since === 'child' ? 'open' : 'openToRun'
  const label = isStory ? copy.takenDown.story.hide : copy.takenDown.take[which]
  const lang = isStory ? langs.takenDown.story.hide : langs.takenDown.take[which]
  return (
    <button className="plain small" onClick={open} lang={lang} data-step={`taking.${since}`}>
      {label}
    </button>
  )
}

/** Once, and what it does is said before. With several circles they choose one first. */
function Asked({ places, page, take, name, isStory, allOf, no }: Props & { places: Place[]; no: () => void }) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const [chosen, setChosen] = useState(onlyOne(places))
  const [why, setWhy] = useState<Reason | null>(null)
  // What went wrong with the other way says nothing about this one.
  const [hasTried, setHasTried] = useState(false)
  const { take: words, story } = copy.takenDown
  const place = places.find(({ circleId }) => circleId === chosen)
  return (
    <section
      className="card outlined"
      lang={isStory ? langs.takenDown.story.stays : langs.takenDown.take.goes}
      data-step="taking.sure"
    >
      {isStory ? (
        <>
          <h2>{story.hide}</h2>
          <p>{story.stays({ name })}</p>
          <p lang={langs.takenDown.story.stillHear}>{story.stillHear}</p>
          <p>{story.shownAgain}</p>
        </>
      ) : (
        <>
          <WhatGoes places={places} chosen={chosen} choose={setChosen} name={name} allOf={allOf} />
          <Why isParent={places[0]?.since === 'child'} chosen={why} choose={setWhy} name={name} />
        </>
      )}
      <p className="soft" lang={langs.takenDown.take.other}>
        {words.other}
      </p>
      <p role="alert" lang={page.trouble ? (langs.takenDown.take.trouble[page.trouble] ?? tag) : undefined}>
        {hasTried && page.trouble && words.trouble[page.trouble]}
      </p>
      <button
        className="big"
        disabled={!place || page.doing === 'working'}
        onClick={() => {
          setHasTried(true)
          if (place) take(place.circleId, place.since, why === 'unsafe')
        }}
        data-step="taking.yes"
      >
        {isStory ? story.yes : words.yes}
      </button>
      <button className="plain" onClick={no} lang={langs.takenDown.take.no} data-step="taking.no">
        {words.no}
      </button>
    </section>
  )
}

/** In the words of a parent or of whoever runs the circle. */
function WhatGoes({ name, allOf, ...circles }: CirclesProps & Pick<Props, 'name' | 'allOf'>) {
  const [{ words: copy, langs }] = useLanguage()
  const [words, lang] = [copy.takenDown.take, langs.takenDown.take]
  const { places, chosen } = circles
  const place = places.find(({ circleId }) => circleId === chosen)
  const isChilds = places[0]?.since === 'child'
  return (
    <>
      <h2>{place ? words.title({ circle: place.name }) : isChilds ? words.open : words.openToRun}</h2>
      {places.length > 1 && <Circles {...circles} />}
      <p>{words.goes}</p>
      {allOf && <p lang={lang[`${allOf}Goes`]}>{words[`${allOf}Goes`]({ name })}</p>}
      <p>{isChilds ? words.stays({ name }) : words.staysToRun({ name })}</p>
    </>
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
    <div className="chips" role="group">
      {places.map(({ circleId, name }) => (
        <button
          key={circleId}
          className="chip"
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

/** After "It feels unsafe": it can be reported as well. Nothing is chosen there yet. */
export function AlsoReport({ what }: { what: CanBeTakenDown }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <>
      <p lang={langs.takenDown.take.alsoReport}>{copy.takenDown.take.alsoReport}</p>
      <Link to={reportOf(what)} className="big quiet" lang={langs.report.open} data-step="report.open">
        {copy.report.open}
      </Link>
    </>
  )
}

export interface Out {
  /** They hid it as whoever runs the circle. */
  isStory?: boolean
  /** What they said that of. */
  unsafe?: CanBeTakenDown | null
}
/** In place of the thing, which is gone for them there. */
export function IsOut({ isStory = false, unsafe = null }: Out) {
  const [{ words: copy, langs }] = useLanguage()
  const [words, lang] = isStory
    ? [copy.takenDown.story.done, langs.takenDown.story.done]
    : [copy.takenDown.take.done, langs.takenDown.take.done]
  return (
    <Page title={words} heading={<span lang={lang}>{words}</span>}>
      {unsafe && <AlsoReport what={unsafe} />}
      <Link to="/" className="big end" data-step="taking.done">
        {copy.sent.done}
      </Link>
    </Page>
  )
}
