import type { ChildId } from '@anvaya/shared'
import { useState } from 'react'
import {
  useChild,
  useChildCircles,
  useChildPhones,
  useNewHere,
  usePartsOfChild,
  useShelf,
  workTogether,
} from '../../../web/src/flows'
import type { ChildPage, PartsOfChild } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { ChildFields, ChildTroubleNote } from '../parts/child-fields'
import { ForThisChild, SharedFor } from '../parts/child-posts'
import { ChildsPhones } from '../parts/childs-phones'
import { ChildsPlaces } from '../parts/childs-places'
import { useAtFirst } from '../parts/at-first'
import { GiveThePhone } from '../parts/hand-over'
import { Holds } from '../parts/holds'
import { NotShownYet, useNewAtFirst } from '../parts/not-shown-yet'
import { PartNotNow } from '../parts/opens'
import { OtherParent } from '../parts/other-parent'
import { NotNow, Page } from '../parts/page'
import { ShelfOf } from '../parts/shelf'
import { Link } from '../router'
import { useWayBack } from '../way-back'

type Flow = ReturnType<typeof useChild>[1]
interface Props {
  page: ChildPage
  flow: Flow
}

/** The one page about a child, for whoever looks after them. Each part that doesn't come leaves the others there. */
export function ChildScreen({ childId }: { childId: ChildId }) {
  const [state, flow] = useChild(childId)
  const back = useWayBack('/children')
  const phones = useChildPhones(childId)
  const [seenNew, newFlow] = useNewHere(childId)
  const shelf = useShelf(childId)
  const [seenPlaces, placesFlow] = useChildCircles(childId)
  const [places, newHere] = workTogether(seenPlaces, seenNew)
  // Whoever has just signed in here needs all of it.
  const again = () => {
    for (const one of [flow, phones[1], newFlow, shelf[1], placesFlow]) void one.open()
  }
  const seen = { places, newHere, phones: phones[0], shelf: shelf[0] }
  const parts = usePartsOfChild(state.show === 'ready', seen)
  if (places.show === 'stepped_back') return <SteppedBack name={places.name} />
  if (state.show === 'removed') return <Removed name={state.name} />
  if (state.show !== 'ready') return <NotNow show={state.show} again={again} />
  if (parts.is !== 'there') return <NotNow show={parts.is} again={again} />
  const all = { phones, shelf, places: [places, placesFlow], newHere: [newHere, newFlow] } as const
  return <All page={state.data} flow={flow} back={back} parts={parts} again={again} {...all} />
}

interface AllProps extends Props {
  back: string
  parts: Extract<PartsOfChild, { is: 'there' }>
  again: () => void
  phones: ReturnType<typeof useChildPhones>
  shelf: ReturnType<typeof useShelf>
  places: Readonly<ReturnType<typeof useChildCircles>>
  newHere: Readonly<ReturnType<typeof useNewHere>>
}
function All({ page, flow, back, parts, again, phones, shelf, places: [places, placesFlow], newHere }: AllProps) {
  // Whatever comes while the page is open stands at its end, where it pushes nothing down under a finger.
  const { atFirst: openAtFirst } = useAtFirst(phones[0], ({ openOn }) => openOn.slice(0, 1))
  const { atFirst: newAtFirst } = useNewAtFirst(newHere)
  const { child } = page
  const wasOpen = openAtFirst.length > 0
  const newToThem = { child, people: newHere, atFirst: newAtFirst }
  return (
    <Page title={child.name} back={back} bar>
      <Profile page={page} flow={flow} />
      {wasOpen && (
        <Holds>
          <ChildsPhones child={child} phones={phones} />
        </Holds>
      )}
      <GiveThePhone child={child} />
      {parts.missing && <PartNotNow show={parts.missing} again={again} />}
      {places.show === 'ready' && (
        <Holds>
          <ChildsPlaces page={places.data} flow={placesFlow} />
          <NotShownYet {...newToThem} came="first" />
        </Holds>
      )}
      <ForThisChild child={child} />
      <ShelfOf child={child} shelf={shelf} />
      <SharedFor child={child} />
      {places.show === 'ready' && parts.otherParent && <OtherParent page={places.data} flow={placesFlow} />}
      {parts.end === 'remove' && <Remove page={page} flow={flow} />}
      {!wasOpen && (
        <Holds isFirm>
          <ChildsPhones child={child} phones={phones} />
        </Holds>
      )}
      {places.show === 'ready' && <NotShownYet {...newToThem} came="later" />}
    </Page>
  )
}

function Profile({ page, flow }: Props) {
  const copy = useWords()
  const { child, doing } = page
  const [isChanging, setIsChanging] = useState(false)
  if (isChanging) {
    const close = () => {
      setIsChanging(false)
    }
    return <Change page={page} flow={flow} close={close} />
  }
  return (
    <>
      <p className="soft">{copy.children.ages[child.ageBand]}</p>
      <p role="status">{doing === 'saved' && <span data-step="child.saved">{copy.children.saved}</span>}</p>
      <button
        className="plain"
        onClick={() => {
          setIsChanging(true)
        }}
        data-step="child.change"
      >
        {copy.children.change}
      </button>
    </>
  )
}

function Change({ page: { child, doing, trouble }, flow, close }: Props & { close: () => void }) {
  const copy = useWords()
  const [about, setAbout] = useState({ name: child.name, ageBand: child.ageBand })
  const send = () => {
    void flow.change(about).then((worked) => {
      if (worked) close()
    })
  }
  return (
    <ChildFields about={about} change={setAbout} send={send}>
      <ChildTroubleNote why={trouble} />
      <button className="big" type="submit" disabled={doing === 'working'} data-step="child.save">
        {doing === 'working' ? copy.children.making : copy.children.save}
      </button>
      <button type="button" className="plain" onClick={close}>
        {copy.children.not}
      </button>
    </ChildFields>
  )
}

function Remove({ page: { child, doing, trouble }, flow }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  const [isAsking, setIsAsking] = useState(false)
  if (!isAsking) {
    return (
      <button
        className="plain"
        onClick={() => {
          setIsAsking(true)
        }}
        lang={langs.children.remove}
        data-step="child.remove"
      >
        {copy.children.remove}
      </button>
    )
  }
  const { title, goes, stays, yes, no } = copy.children.sure
  return (
    <section className="card" lang={langs.children.sure.goes}>
      <h2>{title({ name: child.name })}</h2>
      <p>{goes}</p>
      <p>{stays}</p>
      <ChildTroubleNote why={trouble} />
      <button
        className="big"
        disabled={doing === 'working'}
        onClick={() => void flow.remove()}
        data-step="child.yes-remove"
      >
        {yes}
      </button>
      <button
        className="plain"
        onClick={() => {
          setIsAsking(false)
        }}
      >
        {no}
      </button>
    </section>
  )
}

function Removed({ name }: { name: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const { title, text } = copy.children.removed
  return (
    <Page title={title({ name })}>
      <p className="soft" lang={langs.children.removed.text} data-step="child.removed">
        {text}
      </p>
      <Link to="/children" className="big end">
        {copy.post.shared.done}
      </Link>
    </Page>
  )
}

function SteppedBack({ name }: { name: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const { title, text } = copy.parents.stopped
  return (
    <Page title={title({ name })}>
      <p className="soft" lang={langs.parents.stopped.text} data-step="parent.stopped">
        {text}
      </p>
      <Link to="/children" className="big end">
        {copy.post.shared.done}
      </Link>
    </Page>
  )
}
