import { useState } from 'react'
import type { ReactNode } from 'react'
import { offWhile } from '../../../web/src/flows'
import type { ChildCirclesPage, ChildPlace, useChildCircles } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Link } from '../router'
import { AskParent } from './other-parent'

interface Props {
  page: ChildCirclesPage
  flow: ReturnType<typeof useChildCircles>[1]
  place: ChildPlace
}

/** Only the parents see the child there, until somebody has said whose it is. */
export const isHiddenThere = ({ is, parentIs }: ChildPlace) =>
  is === 'allowed' && (parentIs === 'to_ask' || parentIs === 'asked' || parentIs === 'nobody_to_ask')

/** Who has said whose child this is, and whom this parent can ask. Nothing where nobody has to say it. */
export function WhoseChildHere({ page, flow, place }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  const [wasHidden] = useState(() => isHiddenThere(place))
  const words = copy.places.whose
  const { name } = page.child
  const { name: circle, is, parentIs } = place
  if (is !== 'allowed' || parentIs === null) return null
  return (
    <div className="col" lang={langs.places.whose.first.why} data-step="whose.place">
      {parentIs === 'known' && wasHidden && <p role="status">{words.known({ circle, name })}</p>}
      {parentIs === 'nobody_to_ask' && <Nobody place={place} name={name} />}
      {parentIs === 'to_ask' && <ToAsk page={page} flow={flow} place={place} />}
      {parentIs === 'asked' && <Asked page={page} flow={flow} place={place} />}
      {parentIs === 'from_before' && place.mayBeAsked.length > 0 && (
        <>
          <p className="small soft">{words.from_before({ name })}</p>
          <Folded says={words.who.title({ circle })}>
            <WhoCan page={page} flow={flow} place={place} />
          </Folded>
        </>
      )}
    </div>
  )
}

function Nobody({ place: { circleId, name: circle, amIn }, name }: { place: ChildPlace; name: string }) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const { nobody_to_ask, invite } = copy.places.whose
  return (
    <>
      <p>{nobody_to_ask({ circle, name })}</p>
      {amIn && (
        <Link
          to={`/circles/${circleId}/invite`}
          className="big quiet"
          lang={langs.places.whose.invite ?? tag}
          data-step="whose.invite"
        >
          {invite}
        </Link>
      )}
    </>
  )
}

function Asked({ page, flow, place }: Props) {
  const [{ words: copy }] = useLanguage()
  const { asked, who } = copy.places.whose
  // Whom the other parent asked, this one never reads.
  const names = place.asked.length > 0 ? place.asked.map((one) => one.name ?? copy.somebody) : [copy.somebody]
  return (
    <>
      <p data-step="whose.asked">{asked({ who: names, name: page.child.name })}</p>
      {place.mayBeAsked.length > 0 && (
        <Folded says={who.more}>
          <WhoCan page={page} flow={flow} place={place} />
        </Folded>
      )}
    </>
  )
}

/** There is another parent, or one was asked. Where both are and nobody was asked before, nothing leads here. */
function WithOther({ page, flow, place }: Props) {
  const [{ words: copy }] = useLanguage()
  const { first, other: words } = copy.places.whose
  const { name: circle, isOtherThere } = place
  return (
    <>
      <p>{isOtherThere ? words.thisTime({ circle }) : first.why({ circle, name: page.child.name })}</p>
      {page.other?.hasAgreed && !isOtherThere && (
        <p>
          {words.notThere({ circle })}. {words.then({ circle })}
        </p>
      )}
      <WhoCan page={page} flow={flow} place={place} />
    </>
  )
}

/** Two parents who are both there and both say yes need nobody else. What is chosen here is kept nowhere. */
function ToAsk({ page, flow, place }: Props) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const [way, setWay] = useState<'both' | 'alone' | null>(null)
  const { other, child, places } = page
  const { first } = copy.places.whose
  const { name } = child
  const { name: circle } = place
  const why = <p>{first.why({ circle, name })}</p>
  if (!place.amIn) return why
  if (other) return <WithOther page={page} flow={flow} place={place} />
  const hasAskedBefore = places.some(({ asked }) => asked.length > 0)
  const shown = way ?? (hasAskedBefore ? 'alone' : null)
  if (shown === null) {
    return (
      <>
        <b>{first.title({ name })}</b>
        {why}
        <Way
          says={first.both}
          go={() => {
            setWay('both')
          }}
          step="whose.both"
        />
        <Way
          says={first.alone({ name })}
          go={() => {
            setWay('alone')
          }}
          step="whose.alone"
        />
        <p className="small soft">{first.nobodyIsTold}</p>
      </>
    )
  }
  return (
    <>
      {why}
      {shown === 'both' ? (
        <AskParent page={page} flow={flow} />
      ) : (
        <>
          <WhoCan page={page} flow={flow} place={place} />
          <button
            className="plain"
            onClick={() => {
              setWay('both')
            }}
            data-step="whose.with-me"
          >
            {first.withMe({ name })}
          </button>
        </>
      )}
      {way === 'both' && (
        <button
          className="plain"
          onClick={() => {
            setWay(null)
          }}
          lang={langs.back ?? tag}
          data-step="whose.back"
        >
          {copy.back}
        </button>
      )}
    </>
  )
}

const Way = ({ says, go, step }: { says: string; go: () => void; step: string }) => (
  <button className="big quiet" onClick={go} data-step={step}>
    {says}
  </button>
)

/** Whom to ask, and once more before they are. They read the nickname, whatever they answer. */
function WhoCan({ page: { child, isWorking, isResting }, flow, place }: Props) {
  const [{ words: copy }] = useLanguage()
  const [chosen, setChosen] = useState<string | null>(null)
  const { who: words, sure } = copy.places.whose
  const { circleId, name: circle, mayBeAsked } = place
  const one = mayBeAsked.find(({ personId }) => personId === chosen)
  if (mayBeAsked.length === 0) return null
  return (
    <>
      <b>{words.title({ circle })}</b>
      <p>{words.reads({ name: child.name })}</p>
      <div className="chips">
        {mayBeAsked.map(({ personId, name }) => (
          <button
            key={personId}
            className="chip"
            aria-pressed={personId === chosen}
            onClick={() => {
              setChosen(personId)
            }}
            data-step="whose.who"
          >
            {name}
          </button>
        ))}
      </div>
      {one && (
        <div className="card outlined">
          <b>{sure.title({ who: one.name })}</b>
          <button
            className="big"
            {...offWhile({ isWorking, isResting })}
            onClick={() => void flow.askWhoseChild(circleId, one.personId)}
            data-step="whose.yes-ask"
          >
            {sure.yes({ who: one.name })}
          </button>
          <button
            className="plain"
            onClick={() => {
              setChosen(null)
            }}
          >
            {sure.no}
          </button>
        </div>
      )}
    </>
  )
}

const Folded = ({ says, children }: { says: string; children: ReactNode }) => (
  <details className="help">
    <summary data-step="whose.open">{says}</summary>
    <div className="col">{children}</div>
  </details>
)
