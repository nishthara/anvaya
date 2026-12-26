import type { TakenDown } from '@anvaya/shared'
import { useState } from 'react'
import { useTakenDown } from '../../../web/src/flows'
import type { TakenDownPage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { arrived } from '../../../web-grey/src/dates'
import { NotNow, Page } from '../parts/page'

/** What they took out, whose it was and when, and never what was in it. */
export function TakenOutScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useTakenDown()
  const [kept, setKept] = useState<TakenDown[]>([])
  const [tapped, setTapped] = useState<TakenDown['id'] | null>(null)
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { things, doing, trouble } = state.data
  const words = copy.takenDown.list
  // Whatever comes of it, every line stays until they open this again, or the next one would come under their finger.
  const isGone = ({ id }: TakenDown) => !things.some((one) => one.id === id)
  const all = [...things, ...kept.filter(isGone)].sort((one, other) => other.takenAt.localeCompare(one.takenAt))
  const allow = ({ id }: TakenDown) => {
    setKept(all)
    setTapped(id)
    void flow.letItBack(id)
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
        {all.map((one) => (
          <Out
            key={one.id}
            one={one}
            isOver={isGone(one) || doing === 'working'}
            trouble={one.id === tapped ? trouble : null}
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
  trouble: TakenDownPage['trouble']
  allow: () => void
}
function Out({ one, isOver, trouble, allow }: OutProps) {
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
      {/* Below, or it would push the button away. */}
      <p role="alert" data-step={trouble ? 'taken.trouble' : undefined}>
        {trouble && words.trouble[trouble]}
      </p>
    </section>
  )
}
