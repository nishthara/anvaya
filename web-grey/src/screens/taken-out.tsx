import { useEffect, useState } from 'react'
import { offWhile, useSounds, useTakenDown } from '../../../web/src/flows'
import type { TakenDownPage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { arrived } from '../dates'
import type { Sounds } from '../parts/files'
import { Said } from '../parts/inside'
import { NotNow, Page } from '../parts/page'

type Line = TakenDownPage['things'][number]

/** What they took out, whose it was and when. What was in it only once its author asks for it back. */
export function TakenOutScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useTakenDown()
  const sounds = useSounds()
  const [tapped, setTapped] = useState<string | null>(null)
  const isOpen = state.show === 'ready' && state.data.opened !== null
  const { quiet } = sounds[1]
  // What they may not see any more can't be heard either.
  useEffect(() => {
    if (!isOpen) quiet()
  }, [isOpen, quiet])
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { things, opened, doing, isResting, trouble } = state.data
  const words = copy.takenDown.list
  const allow = ({ id }: Line) => {
    setTapped(id)
    void flow.letItBack(id)
  }
  return (
    <Page title={words.title} heading={<span lang={langs.takenDown.list.title}>{words.title}</span>} back="/me">
      <div className="col roomy">
        {things.length === 0 && (
          <p className="soft" lang={langs.takenDown.list.none}>
            {words.none}
          </p>
        )}
        {things.map((one) => (
          <Out
            key={one.id}
            one={one}
            isOver={one.isOver || doing === 'working'}
            isResting={isResting}
            trouble={trouble && one.id === tapped ? words.trouble[trouble] : null}
            allow={() => {
              allow(one)
            }}
            opened={opened?.id === one.id ? opened : null}
            open={() => {
              setTapped(one.id)
              void flow.openIt(one.id)
            }}
            sounds={sounds}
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
  /** Below its button, so it moves nothing that they are tapping. */
  trouble: string | null
  allow: () => void
  opened: TakenDownPage['opened']
  open: () => void
  sounds: Sounds
}
const kindOf = ({ isReply, kind, said }: OutProps['one']) => (isReply || kind === 'turn' ? (said ?? 'reply') : kind)
/** Only these have a place of their own, where they stand again after a yes. */
const standsAgain = ({ isReply, kind }: OutProps['one']) => isReply || kind === 'turn'
function Out({ one, isOver, isResting, trouble, allow, opened, open, sounds }: OutProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const [words, lang] = [copy.takenDown.list, langs.takenDown.list]
  const what = kindOf(one)
  const name = one.author.name ?? copy.somebody
  return (
    <section className="card outlined" data-step="taken.thing">
      <h2 lang={lang[what]}>{words[what]({ name })}</h2>
      <p className="small soft">{arrived(one.takenAt, copy.dates, tag)}</p>
      <WhatComes one={one} name={name} />
      {one.mayOpen && !one.isOver && !opened && (
        <button
          className="big quiet"
          {...offWhile({ isWorking: isOver, isResting })}
          onClick={open}
          lang={lang.open}
          data-step="taken.look"
        >
          {words.open}
        </button>
      )}
      {opened && (
        <>
          <p role="status" className="where-a-button-was" lang={lang.opened} data-step="taken.opened">
            {words.opened}
          </p>
          <Said thing={opened} sounds={sounds} />
        </>
      )}
      <button
        className="big quiet"
        {...offWhile({ isWorking: isOver, isResting })}
        onClick={allow}
        lang={one.adminsLetItBack ? lang.put : lang.allow}
        data-step="taken.allow"
      >
        {one.adminsLetItBack ? words.put : words.allow}
      </button>
      <p role="alert">{trouble && <span data-step="taken.trouble">{trouble}</span>}</p>
    </section>
  )
}

/** What their yes does, or did when it was an admin's. Only what was said there stands there again by itself. */
function WhatComes({ one, name }: { one: Line; name: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const [words, lang] = [copy.takenDown.list, langs.takenDown.list]
  if (one.adminsLetItBack) {
    return standsAgain(one) ? (
      <p lang={lang.adminsReply}>{words.adminsReply}</p>
    ) : (
      <p lang={lang.admins}>{words.admins({ name })}</p>
    )
  }
  return (
    <>
      {one.isAskedFor && (
        <p lang={lang.asked} data-step="taken.asked">
          {words.asked({ name })}
        </p>
      )}
      <p className="small soft" lang={standsAgain(one) ? lang.allowReply : lang.allowHint}>
        {standsAgain(one) ? words.allowReply : words.allowHint({ name })}
      </p>
    </>
  )
}
