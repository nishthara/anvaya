import type { TakenDown } from '@anvaya/shared'
import { useState } from 'react'
import { useTakenDown } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { arrived } from '../dates'
import { NotNow, Page } from '../parts/page'

/** What they took out, whose it was and when, and never what was in it. */
export function TakenOutScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useTakenDown()
  const [kept, setKept] = useState<TakenDown[]>([])
  const [tapped, setTapped] = useState<string | null>(null)
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { things, doing, trouble } = state.data
  const words = copy.takenDown.list
  // Every line stays where it was until the list is opened again, or the next one would come under their finger.
  const isOver = ({ id }: TakenDown) => !things.some((one) => one.id === id)
  const all = [...things, ...kept.filter(isOver)].sort((one, other) => other.takenAt.localeCompare(one.takenAt))
  const allow = ({ id }: TakenDown) => {
    setKept(all)
    setTapped(id)
    void flow.letItBack(id)
  }
  return (
    <Page title={words.title} heading={<span lang={langs.takenDown.list.title}>{words.title}</span>} back="/me">
      <div className="col roomy" lang={langs.takenDown.list.title}>
        {all.length === 0 && <p className="soft">{words.none}</p>}
        {all.map((one) => (
          <Out
            key={one.id}
            one={one}
            isOver={isOver(one) || doing === 'working'}
            trouble={trouble && one.id === tapped ? words.trouble[trouble] : null}
            allow={() => {
              allow(one)
            }}
          />
        ))}
      </div>
    </Page>
  )
}

interface OutProps {
  one: TakenDown
  isOver: boolean
  /** Below its button, so it moves nothing that they are tapping. */
  trouble: string | null
  allow: () => void
}
function Out({ one, isOver, trouble, allow }: OutProps) {
  const [{ words: copy, tag }] = useLanguage()
  const words = copy.takenDown.list
  const name = one.author.name ?? copy.somebody
  return (
    <section className="card outlined" data-step="taken.thing">
      <h2>{words[one.kind]({ name })}</h2>
      <p className="small soft">{arrived(one.takenAt, copy.dates, tag)}</p>
      {one.adminsLetItBack ? (
        <p>{words.admins({ name })}</p>
      ) : (
        <>
          {one.isAskedFor && <p data-step="taken.asked">{words.asked({ name })}</p>}
          <p className="small soft">{words.allowHint({ name })}</p>
        </>
      )}
      <button className="big quiet" disabled={isOver} onClick={allow} data-step="taken.allow">
        {one.adminsLetItBack ? words.put : words.allow}
      </button>
      <p role="alert">{trouble && <span data-step="taken.trouble">{trouble}</span>}</p>
    </section>
  )
}
