import type { Named, Newcomer } from '@anvaya/shared'
import type { useNewHere } from '../../../web/src/flows'
import { useLanguage } from '../copy'

interface Props {
  child: { name: string }
  /** The page asks for them, and waits: a yes here works with one tap, so it must never push in under a finger. */
  people: ReturnType<typeof useNewHere>
}

/** On the child's page: who came to a circle later, and doesn't see this child yet. */
export function NotShownYet({ child: { name }, people: [state, flow] }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  if (state.show !== 'ready') return null
  const { asks, others, isWorking, trouble, did } = state.data
  const all = [...asks, ...others]
  const words = copy.newHere
  const called = (one: Named) => one.name ?? copy.somebody
  return (
    <>
      {circlesOf(all).map(({ circle, there, waitsFor }) => (
        <section key={circle.id} className="card" lang={langs.newHere.list} data-step="child.not-shown">
          <b>{circle.name}</b>
          {there.length > 0 && <p>{words.list({ name, who: there.map(({ person }) => called(person)) })}</p>}
          {there.length === 0 && <p>{words.notMine({ circle: circle.name, others: waitsFor.map(called), name })}</p>}
          {there.filter(mayBeLetIn).map(({ id, person }) => (
            <div key={id} className="col tight">
              <p className="small soft">{words.means({ who: called(person), name })}</p>
              <button
                className="big quiet"
                disabled={isWorking}
                onClick={() => void flow.letSee(id)}
                data-step="child.let-see"
              >
                {words.yes({ who: called(person), name })}
              </button>
            </div>
          ))}
        </section>
      ))}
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

type There = Newcomer & { person: Named }
const isThere = (one: Newcomer): one is There => one.person !== null
/** Whether it is really them is asked first, on the card. */
const mayBeLetIn = ({ saidYes, isUnconfirmed }: There) => !saidYes && !isUnconfirmed

function circlesOf(all: Newcomer[]) {
  return [...new Map(all.map(({ circle }) => [circle.id, circle])).values()].map((circle) => {
    const here = all.filter((one) => one.circle.id === circle.id)
    return { circle, there: here.filter(isThere), waitsFor: here.find((one) => !isThere(one))?.waitsFor ?? [] }
  })
}
