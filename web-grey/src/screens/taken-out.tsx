import { useState } from 'react'
import { offWhile, useTakenDown } from '../../../web/src/flows'
import type { TakenDownPage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { arrived } from '../dates'
import { NotNow, Page } from '../parts/page'

type Line = TakenDownPage['things'][number]

/** What they took out, whose it was and when, and never what was in it. */
export function TakenOutScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useTakenDown()
  const [tapped, setTapped] = useState<string | null>(null)
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { things, doing, isResting, trouble } = state.data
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
}
function Out({ one, isOver, isResting, trouble, allow }: OutProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const [words, lang] = [copy.takenDown.list, langs.takenDown.list]
  const what = one.isReply ? 'reply' : one.kind
  const name = one.author.name ?? copy.somebody
  return (
    <section className="card outlined" data-step="taken.thing">
      <h2 lang={lang[what]}>{words[what]({ name })}</h2>
      <p className="small soft">{arrived(one.takenAt, copy.dates, tag)}</p>
      <WhatComes one={one} name={name} />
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

/** What their yes does, or did when it was an admin's. Only a reply stands there again by itself. */
function WhatComes({ one, name }: { one: Line; name: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const [words, lang] = [copy.takenDown.list, langs.takenDown.list]
  if (one.adminsLetItBack) {
    return one.isReply ? (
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
      <p className="small soft" lang={one.isReply ? lang.allowReply : lang.allowHint}>
        {one.isReply ? words.allowReply : words.allowHint({ name })}
      </p>
    </>
  )
}
