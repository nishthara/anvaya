import type { CircleId, ReadingId } from '@anvaya/shared'
import { useState } from 'react'
import { soonReadableOf, useStoriesAloud } from '../../../web/src/flows'
import type {
  GatheringPage,
  Part,
  ReadableStory,
  SoonReadable,
  StoriesAloudPage,
  StoryAloudTrouble,
  useGathering,
} from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { ReadAloud } from './read-aloud'

export type StoriesAloud = ReturnType<typeof useStoriesAloud>
type GatheringFlow = ReturnType<typeof useGathering>[1]

/** Whatever somebody plays, the other is quiet: the people themselves, or AI. */
export function useOneSound(told: GatheringFlow, circleId: CircleId): { flow: GatheringFlow; aloud: StoriesAloud } {
  const [state, read] = useStoriesAloud(circleId)
  const quiet = () => {
    told.quiet()
    read.quiet()
  }
  const flow: GatheringFlow = {
    ...told,
    quiet,
    play(id) {
      read.quiet()
      return told.play(id)
    },
  }
  const aloud = {
    ...read,
    play(id: ReadingId) {
      told.quiet()
      return read.play(id)
    },
  }
  return { flow, aloud: [state, aloud] }
}

interface StoryAloudProps {
  part: Part
  page: GatheringPage
  aloud: StoriesAloud
}

/** Whether it was so at any time since this came into sight. */
function useEver(isSo: boolean): boolean {
  const [wasSo, setWasSo] = useState(isSo)
  if (isSo && !wasSo) setWasSo(true)
  return isSo || wasSo
}

/**
 * Having a story read by AI. The button is there from the start and stays where it is, whatever we hear later, so nothing
 * moves under a finger. The rest opens below it after a tap. It costs money, so nothing is asked for without one, also
 * when the words of a recording come only after they tapped.
 */
export function StoryAloud({ part, page: { me, members }, aloud }: StoryAloudProps) {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = aloud
  const [isOpen, setIsOpen] = useState(false)
  const soon = soonReadableOf(part, members, me.id)
  const wasComing = useEver(soon?.is === 'coming')
  const hadOne = useEver(soon?.is === 'ready' && hasReading(state, soon.story))
  if (!soon || (soon.is === 'never' && !wasComing)) return null
  const isCutOff = state.show === 'offline' || state.show === 'failed'
  const tap = () => {
    if (isCutOff) {
      setIsOpen(true)
      void flow.open()
      return
    }
    setIsOpen(!isOpen)
    if (isOpen) flow.quiet()
    // With only one way to have it read, that is what they asked for. Not once one was deleted: a new one costs again.
    else if (!hadOne && soon.is === 'ready' && hasOneWay(state, soon.story)) void flow.ask(soon.story, 'standard')
  }
  const { read } = copy.aloud.here
  const again = `${read} · ${copy.tryAgain}`
  return (
    <section className="col" data-step="story.aloud">
      <button
        className="big quiet keeps-room"
        aria-expanded={isOpen}
        onClick={tap}
        lang={langs.aloud.here.read}
        data-room={again}
        data-step="story.read"
      >
        <span>{isCutOff ? again : read}</span>
      </button>
      {isOpen && <Opened soon={soon} members={members} me={me} aloud={aloud} />}
    </section>
  )
}

const itemsOf = ({ readings }: StoriesAloudPage, { turnId }: ReadableStory) =>
  readings.filter(({ reading: { what } }) => what.kind === 'story' && what.turnId === turnId)

const hasReading = (state: StoriesAloud[0], story: ReadableStory) =>
  state.show === 'ready' && itemsOf(state.data, story).length > 0

const hasOneWay = (state: StoriesAloud[0], story: ReadableStory) =>
  state.show === 'ready' && !hasReading(state, story) && !(story.isMine && state.data.hasLent)

interface OpenedProps extends Pick<GatheringPage, 'me' | 'members'> {
  soon: SoonReadable
  aloud: StoriesAloud
}

function Opened({ soon, members, me, aloud: [state, flow] }: OpenedProps) {
  const copy = useWords()
  if (soon.is === 'never') return <Trouble why="not_this_one" />
  if (state.show !== 'ready' && state.show !== 'loading')
    return <Trouble why={state.show === 'gone' ? 'not_found' : state.show} />
  if (state.show === 'loading' || soon.is === 'coming') return <p role="status">{copy.aloud.going}</p>
  return <Ways story={soon.story} members={members} me={me} page={state.data} flow={flow} />
}

type WaysProps = Pick<OffersProps, 'story' | 'page' | 'flow'> & Pick<GatheringPage, 'me' | 'members'>

function Ways({ story, members, me, page, flow }: WaysProps) {
  const copy = useWords()
  const { doing } = page
  const items = itemsOf(page, story)
  const isAbout = 'turnId' in doing && doing.turnId === story.turnId
  return (
    <>
      {items.length > 0 && (
        <ul className="col">
          {items.map((item) => (
            <ReadAloud
              key={item.reading.id}
              item={item}
              page={{ ...page, me, circle: { members } }}
              flow={flow}
              name={copy.aloud.here.title}
            />
          ))}
        </ul>
      )}
      <Offers story={story} items={items} page={page} flow={flow} />
      {isAbout && <WhatCameOfIt doing={doing} />}
    </>
  )
}

function WhatCameOfIt({ doing }: Pick<StoriesAloudPage, 'doing'>) {
  const [{ words: copy, langs }] = useLanguage()
  if (doing.is === 'refused') return <Trouble why={doing.why} />
  if (doing.is !== 'asked' || !doing.inStandard) return null
  return (
    <p role="status" className="card" lang={langs.aloud.inStandard}>
      {copy.aloud.inStandard}
    </p>
  )
}

interface OffersProps {
  story: ReadableStory
  items: StoriesAloudPage['readings']
  page: StoriesAloudPage
  flow: StoriesAloud[1]
}

/** Only what isn't there yet. One that didn't work can be asked for again. */
function Offers({ story, items, page: { hasLent, doing, isResting }, flow }: OffersProps) {
  const [{ words: copy, langs }] = useLanguage()
  const isThere = (kind: 'standard' | 'copied') =>
    items.some(({ reading: { voice, status } }) => voice.kind === kind && status !== 'failed')
  const isWorking = doing.is === 'working'
  const { standard, own, ownText } = copy.aloud.here
  return (
    <>
      {!isThere('standard') && (
        <button
          className="big quiet"
          disabled={isResting || isWorking}
          onClick={() => void flow.ask(story, 'standard')}
          lang={langs.aloud.here.standard}
          data-step="story.read-standard"
        >
          {isWorking && doing.turnId === story.turnId ? copy.aloud.going : standard}
        </button>
      )}
      {story.isMine && hasLent && !isThere('copied') && (
        <div className="col tight" lang={langs.aloud.here.own}>
          <button
            className="big quiet"
            disabled={isResting || isWorking}
            onClick={() => void flow.ask(story, 'own')}
            data-step="story.read-own"
          >
            {own}
          </button>
          <span className="small soft middle">{ownText}</span>
        </div>
      )}
    </>
  )
}

function Trouble({ why }: { why: StoryAloudTrouble }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <p role="alert" lang={langs.aloud.here.trouble[why]} data-step="story.trouble">
      {copy.aloud.here.trouble[why]}
    </p>
  )
}
