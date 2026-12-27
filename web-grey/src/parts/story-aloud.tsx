import type { CircleId, ReadingId } from '@anvaya/shared'
import { useState } from 'react'
import { readableOf, useStoriesAloud } from '../../../web/src/flows'
import type {
  GatheringPage,
  Part,
  ReadableStory,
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

/**
 * Having a story read by AI. The button is there from the start and stays where it is, whatever we hear later, so nothing
 * moves under a finger. The rest opens below it after a tap. It costs money, so nothing is asked for without one.
 */
export function StoryAloud({ part, page: { me, members }, aloud }: StoryAloudProps) {
  const [{ words: copy, langs }] = useLanguage()
  const [isOpen, setIsOpen] = useState(false)
  const story = readableOf(part, members, me.id)
  if (!story) return null
  const [state, flow] = aloud
  const isCutOff = state.show === 'offline' || state.show === 'failed'
  const tap = () => {
    if (isCutOff) {
      setIsOpen(true)
      void flow.open()
      return
    }
    setIsOpen(!isOpen)
    if (isOpen) flow.quiet()
    // With only one way to have it read, that is what they asked for.
    else if (state.show === 'ready' && hasOneWay(state.data, story)) void flow.ask(story, 'standard')
  }
  const { read } = copy.aloud.here
  return (
    <section className="col" data-step="story.aloud">
      <button
        className="big quiet"
        aria-expanded={isOpen}
        onClick={tap}
        lang={langs.aloud.here.read}
        data-step="story.read"
      >
        {isCutOff ? `${read} · ${copy.tryAgain}` : read}
      </button>
      {isOpen && <Opened story={story} members={members} me={me} aloud={aloud} />}
    </section>
  )
}

const itemsOf = ({ readings }: StoriesAloudPage, { turnId }: ReadableStory) =>
  readings.filter(({ reading: { what } }) => what.kind === 'story' && what.turnId === turnId)

const hasOneWay = (page: StoriesAloudPage, story: ReadableStory) =>
  itemsOf(page, story).length === 0 && !(story.isMine && page.hasLent)

interface OpenedProps extends Pick<GatheringPage, 'me' | 'members'> {
  story: ReadableStory
  aloud: StoriesAloud
}

function Opened({ story, members, me, aloud: [state, flow] }: OpenedProps) {
  const copy = useWords()
  if (state.show === 'loading') return <p role="status">{copy.aloud.going}</p>
  if (state.show !== 'ready') return <Trouble why={state.show === 'gone' ? 'not_found' : state.show} />
  const page = state.data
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
