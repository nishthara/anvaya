import type { ReactNode } from 'react'
import { offWhile } from '../../../web/src/flows'
import type { ChildCirclesPage, ChildPlace, useChildCircles, useNewHere } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import type { Said } from '../copy'
import { MayNowSee, NotShownYet } from './not-shown-yet'
import { Sure } from './sure'
import { isHiddenThere, WhoseChildHere } from './whose-child'

interface Props {
  page: ChildCirclesPage
  flow: ReturnType<typeof useChildCircles>[1]
}
interface PlacesProps extends Props {
  newHere: ReturnType<typeof useNewHere>
}

/** Each circle, and whether this child may be seen there. */
export function ChildsPlaces({ page, flow, newHere }: PlacesProps) {
  const [{ words: copy, langs }] = useLanguage()
  const { child, places, trouble } = page
  return (
    <section className="stack">
      <h2 lang={langs.places.title}>{copy.places.title({ name: child.name })}</h2>
      {places.length === 0 && <p lang={langs.places.none}>{copy.places.none}</p>}
      {places.map((place) => (
        <Place key={place.circleId} place={place} page={page} flow={flow}>
          <NotShownYet child={child.name} circleId={place.circleId} newHere={newHere} />
        </Place>
      ))}
      {places.some(isOpenToMe) && (
        <p className="small soft" lang={langs.places.means}>
          {copy.places.means}
        </p>
      )}
      <p role="alert" lang={trouble ? langs.places.trouble[trouble] : undefined}>
        {trouble && copy.places.trouble[trouble]}
      </p>
      <MayNowSee child={child.name} state={newHere[0]} />
    </section>
  )
}

const isOpenToMe = ({ is }: ChildPlace) => is === 'out' || is === 'waits_for_me'

interface PlaceProps extends Props {
  place: ChildPlace
  children: ReactNode
}
function Place({ place, page, flow, children }: PlaceProps) {
  const { child, other, isWorking, isResting } = page
  const [{ words: copy, langs }] = useLanguage()
  const { circleId, name: circle, is, amIn } = place
  const { sure, notMine, allow, keepOut, takeBackYes } = copy.places
  const says = [
    isHiddenThere(place) ? '' : howItIs(place, { name: child.name, who: other?.name ?? copy.somebody }, copy),
    amIn ? '' : notMine,
  ].filter((one) => one !== '')
  return (
    <div className="item" data-step="child.place">
      <b className="sign">{circle}</b>
      {says.length > 0 && <p lang={langs.places.is[is]}>{says.join(' ')}</p>}
      <WhoseChildHere page={page} flow={flow} place={place} />
      {children}
      {isOpenToMe(place) && (
        <button
          className="press other"
          {...offWhile({ isWorking, isResting })}
          onClick={() => void flow.allow(circleId)}
          lang={langs.places.allow}
          data-step="child.allow"
        >
          {allow({ circle })}
        </button>
      )}
      {is === 'waits_for_other' && (
        <button
          className="press other"
          {...offWhile({ isWorking, isResting })}
          onClick={() => void flow.keepOut(circleId)}
          lang={langs.places.takeBackYes}
          data-step="child.take-back-yes"
        >
          {takeBackYes}
        </button>
      )}
      {is === 'allowed' && (
        <Sure
          open={keepOut({ circle })}
          title={sure.title({ name: child.name, circle })}
          text={sure.goes({ name: child.name })}
          yes={sure.yes}
          no={sure.no}
          lang={langs.places.keepOut}
          isWorking={isWorking}
          isResting={isResting}
          act={() => void flow.keepOut(circleId)}
          steps={{ open: 'child.keep-out', yes: 'child.yes-keep-out' }}
        />
      )}
    </div>
  )
}

function howItIs({ is, waitsFor }: ChildPlace, { name, who }: { name: string; who: string }, copy: Said): string {
  const words = copy.places.is
  switch (is) {
    case 'without_children':
      return words.without_children
    case 'waits_for_me':
      return words.waits_for_me({ who, name })
    case 'waits_for_other':
      return words.waits_for_other({ who: waitsFor.map((one) => one.name ?? copy.somebody) })
    case 'allowed':
    case 'out':
      return words[is]({ name })
  }
}
