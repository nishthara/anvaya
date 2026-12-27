import { useState } from 'react'
import { offWhile, useTakenDown } from '../../../web/src/flows'
import type { TakenDownPage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { arrived } from '../../../web-grey/src/dates'
import { NotNow, Page } from '../parts/page'

type Line = TakenDownPage['things'][number]

/** What they took out, whose it was and when, and never what was in it. */
export function TakenOutScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useTakenDown()
  const [tapped, setTapped] = useState<Line['id'] | null>(null)
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { things, doing, isResting, trouble } = state.data
  const words = copy.takenDown.list
  const allow = ({ id }: Line) => {
    setTapped(id)
    void flow.letItBack(id)
  }
  return (
    <Page
      quiet
      title={words.title}
      heading={<span lang={langs.takenDown.list.title}>{words.title}</span>}
      back="/me"
      scene={things.length === 0 && <p lang={langs.takenDown.list.none}>{words.none}</p>}
    >
      <div className="stack roomy" lang={langs.takenDown.list.title}>
        {things.map((one) => (
          <Out
            key={one.id}
            one={one}
            isOver={one.isOver || doing === 'working'}
            isResting={isResting}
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
  one: Line
  isOver: boolean
  isResting: boolean
  trouble: TakenDownPage['trouble']
  allow: () => void
}
function Out({ one, isOver, isResting, trouble, allow }: OutProps) {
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
      <button
        className="press other"
        {...offWhile({ isWorking: isOver, isResting })}
        onClick={allow}
        data-step="taken.allow"
      >
        {one.adminsLetItBack ? words.put : words.allow}
      </button>
      {/* Below, or it would push the button away. */}
      <p role="alert" data-step={trouble ? 'taken.trouble' : undefined}>
        {trouble && words.trouble[trouble]}
      </p>
    </section>
  )
}
