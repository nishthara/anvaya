import type { CircleId, Named, Newcomer } from '@anvaya/shared'
import { Fragment } from 'react'
import type { useNewHere } from '../../../web/src/flows'
import { useLanguage } from '../copy'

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
  const { asks, others, isWorking } = state.data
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
            disabled={isWorking}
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
  const called = (one: Named) => one.name ?? copy.somebody
  return (
    <>
      <p role="alert" lang={trouble ? langs.newHere.trouble[trouble] : undefined}>
        {trouble && words.trouble[trouble]}
      </p>
      <p role="status" lang={langs.newHere.done}>
        {did?.about.person &&
          (did.waitsFor.length > 0
            ? words.waits({ others: did.waitsFor.map(called) })
            : words.done({ who: called(did.about.person), name }))}
      </p>
    </>
  )
}
