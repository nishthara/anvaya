import type { Named, Newcomer } from '@anvaya/shared'
import { offWhile } from '../../../web/src/flows'
import type { NewHerePage, useNewHere } from '../../../web/src/flows'
import { useState } from 'react'
import { useLanguage } from '../copy'
import { cameThen, useAtFirst } from './at-first'
import type { AtFirst, Came } from './at-first'

interface Props {
  child: { name: string }
  /** A yes here works with one tap, so it must never push in under a finger. It rests a moment when they come back. */
  people: Readonly<ReturnType<typeof useNewHere>>
  atFirst: AtFirst<string>['atFirst']
  came: Came
}

type People = Props['people']
export const useNewAtFirst = ([state]: People) =>
  useAtFirst(state, ({ asks, others }) => [...asks, ...others].map(({ id }) => id))

/** On the child's page: who came to a circle later, and doesn't see this child yet. */
export function NotShownYet({ child: { name }, people: [state, flow], atFirst, came }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  /** What became of a yes is said where it was given. */
  const [isAnswered, setIsAnswered] = useState(false)
  if (state.show !== 'ready') return null
  const { asks, others, isWorking, isResting, trouble, did } = state.data
  const all = [...asks, ...others].filter(({ id }) => cameThen(atFirst, id) === came)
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
                {...offWhile({ isWorking, isResting })}
                onClick={() => {
                  setIsAnswered(true)
                  void flow.letSee(id)
                }}
                data-step="child.let-see"
              >
                {words.yes({ who: called(person), name })}
              </button>
            </div>
          ))}
        </section>
      ))}
      <p role="alert" lang={trouble ? langs.newHere.trouble[trouble] : undefined}>
        {isAnswered && trouble && words.trouble[trouble]}
      </p>
      <p role="status">{isAnswered && did && <Said did={did} name={name} />}</p>
    </>
  )
}

/** Only once we could look again does anybody know whether they see the child now. */
function Said({ did: { is, about, waitsFor }, name }: { did: NonNullable<NewHerePage['did']>; name: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const [words, lang] = [copy.newHere, langs.newHere]
  const called = (one: Named) => one.name ?? copy.somebody
  if (is !== 'yes' || !about.person) return <span lang={lang.thanks}>{words.thanks}</span>
  if (waitsFor.length > 0) return <span lang={lang.waits}>{words.waits({ others: waitsFor.map(called) })}</span>
  const done = about.isChildKnown ? 'done' : 'doneOnceKnown'
  return <span lang={lang[done]}>{words[done]({ who: called(about.person), name })}</span>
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
