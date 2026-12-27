import type { CircleId, Named, Newcomer } from '@anvaya/shared'
import { Fragment } from 'react'
import { offWhile } from '../../../web/src/flows'
import type { NewHerePage, useNewHere } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'

type NewHere = ReturnType<typeof useNewHere>
interface Props {
  /** The nickname. */
  child: string
  circleId: CircleId
  newHere: NewHere
}

/** With one circle on the child's page: who came there later, and doesn't see this child yet. */
export function NotShownYet({ child: name, circleId, newHere: [state, flow] }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  if (state.show !== 'ready') return null
  const { asks, others, isWorking, isResting } = state.data
  const here = [...asks, ...others].filter(({ circle }) => circle.id === circleId)
  const [first] = here
  if (!first) return null
  const words = copy.newHere
  const called = (one: Named) => one.name ?? copy.somebody
  const there = here.filter(isThere)
  return (
    <div className="stack tight" lang={langs.newHere.list} data-step="child.not-shown">
      <p>
        {there.length > 0
          ? words.list({ name, who: there.map(({ person }) => called(person)) })
          : words.notMine({ circle: first.circle.name, others: first.waitsFor.map(called), name })}
      </p>
      {there.filter(mayBeLetIn).map(({ id, person }) => (
        <Fragment key={id}>
          <p className="small soft">{words.means({ who: called(person), name })}</p>
          <button
            className="press other"
            {...offWhile({ isWorking, isResting })}
            onClick={() => void flow.letSee(id)}
            data-step="child.let-see"
          >
            {words.yes({ who: called(person), name })}
          </button>
        </Fragment>
      ))}
    </div>
  )
}

type There = Newcomer & { person: Named }
const isThere = (one: Newcomer): one is There => one.person !== null
/** Whether it is really them is asked first, on the card. */
const mayBeLetIn = ({ saidYes, isUnconfirmed }: There) => !saidYes && !isUnconfirmed

/** Below all circles, because nothing may be left to say beside the one that it was about. */
export function MayNowSee({ child: name, state }: { child: string; state: NewHere[0] }) {
  const [{ words: copy, langs }] = useLanguage()
  if (state.show !== 'ready') return null
  const { did, trouble } = state.data
  const words = copy.newHere
  return (
    <>
      <p role="alert" lang={trouble ? langs.newHere.trouble[trouble] : undefined}>
        {trouble && words.trouble[trouble]}
      </p>
      <p role="status" lang={langs.newHere.done}>
        {did && <Said did={did} name={name} />}
      </p>
    </>
  )
}

/** Only once we could look again does anybody know whether they see the child now. */
function Said({ did: { is, about, waitsFor }, name }: { did: NonNullable<NewHerePage['did']>; name: string }) {
  const copy = useWords()
  const called = (one: Named) => one.name ?? copy.somebody
  if (is !== 'yes' || !about.person) return copy.newHere.thanks
  return waitsFor.length > 0
    ? copy.newHere.waits({ others: waitsFor.map(called) })
    : copy.newHere[about.isChildKnown ? 'done' : 'doneOnceKnown']({ who: called(about.person), name })
}
