import type { TakenDown } from '@anvaya/shared'
import { useState } from 'react'
import { useTakenDown } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { arrived } from '../../../web-grey/src/dates'
import { NotNow, Page } from '../parts/page'

/** What they took out, whose it was and when, and never what was in it. */
export function TakenOutScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useTakenDown()
  const [done, setDone] = useState<TakenDown[]>([])
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { things, doing, trouble } = state.data
  const words = copy.takenDown.list
  // What they let back stays where it was, or the next one would come under their finger.
  const isDone = ({ id }: TakenDown) => !things.some((one) => one.id === id)
  const all = [...things, ...done.filter(isDone)].sort((one, other) => other.takenAt.localeCompare(one.takenAt))
  const allow = async (one: TakenDown) => {
    if (await flow.letItBack(one.id)) setDone([...done, one])
  }
  return (
    <Page
      quiet
      title={words.title}
      heading={<span lang={langs.takenDown.list.title}>{words.title}</span>}
      back="/me"
      scene={all.length === 0 && <p lang={langs.takenDown.list.none}>{words.none}</p>}
    >
      <div className="stack roomy" lang={langs.takenDown.list.title}>
        <p role="alert">{trouble && words.trouble[trouble]}</p>
        {all.map((one) => (
          <Out key={one.id} one={one} isOver={isDone(one) || doing === 'working'} allow={() => void allow(one)} />
        ))}
      </div>
    </Page>
  )
}

function Out({ one, isOver, allow }: { one: TakenDown; isOver: boolean; allow: () => void }) {
  const [{ words: copy, tag }] = useLanguage()
  const words = copy.takenDown.list
  const name = one.author.name ?? copy.somebody
  return (
    <section className="plainly" data-step="taken.thing">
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
      <button className="press other" disabled={isOver} onClick={allow} data-step="taken.allow">
        {one.adminsLetItBack ? words.put : words.allow}
      </button>
    </section>
  )
}
