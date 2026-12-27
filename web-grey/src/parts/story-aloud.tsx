import type { CircleId, ReadingId } from '@anvaya/shared'
import { useEffect, useState } from 'react'
import { noSecondTap, offWhile, soonReadableOf, useStoriesAloud } from '../../../web/src/flows'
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
import { Link } from '../router'
import { InOwnVoice, ownOf } from './in-own-voice'
import type { Own } from './in-own-voice'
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
      {isOpen && <Opened soon={soon} isMine={isBy(part, me)} members={members} me={me} aloud={aloud} />}
    </section>
  )
}

const isBy = ({ story }: Part, { id }: GatheringPage['me']) => story?.author.personId === id

const itemsOf = ({ readings }: StoriesAloudPage, { turnId }: ReadableStory) =>
  readings.filter(({ reading: { what } }) => what.kind === 'story' && what.turnId === turnId)

const hasReading = (state: StoriesAloud[0], story: ReadableStory) =>
  state.show === 'ready' && itemsOf(state.data, story).length > 0

const hasOneWay = (state: StoriesAloud[0], story: ReadableStory) =>
  state.show === 'ready' && !hasReading(state, story) && !(story.isMine && state.data.hasLent)

interface OpenedProps extends Pick<GatheringPage, 'me' | 'members'> {
  soon: SoonReadable
  isMine: boolean
  aloud: StoriesAloud
}

/** Whoever tapped before everything was known may be about to tap what stands below. Deleting and reading must wait then. */
function useRestsOnceKnown(isKnown: boolean): boolean {
  const [rests, setRests] = useState(!isKnown)
  useEffect(() => {
    if (!isKnown || !rests) return
    let isHere = true
    void noSecondTap(true).then(() => {
      if (isHere) setRests(false)
    })
    return () => {
      isHere = false
    }
  }, [isKnown, rests])
  return rests
}

function Opened(props: OpenedProps) {
  const rests = useRestsOnceKnown(props.aloud[0].show === 'ready' && props.soon.is === 'ready')
  // Whether they lent their voice is known a moment later, and then the way to read in it would push down what is below.
  const [wasEarly] = useState(props.aloud[0].show !== 'ready')
  return <InIt {...props} rests={rests} hasRoomForOwn={props.isMine && wasEarly} />
}

type InItProps = OpenedProps & { rests: boolean; hasRoomForOwn: boolean }

function InIt({ soon, isMine, members, me, aloud: [state, flow], rests, hasRoomForOwn }: InItProps) {
  if (state.show !== 'ready' && state.show !== 'loading' && soon.is !== 'never')
    return <Trouble why={state.show === 'gone' ? 'not_found' : state.show} />
  // Whoever tapped early may tap again, so what they can choose stands in its place already, switched off.
  if (state.show !== 'ready' || soon.is !== 'ready') {
    return <NotYet isNever={soon.is === 'never'} own={ownOf(isMine && hasLentIn(state), hasRoomForOwn)} />
  }
  return (
    <Ways
      story={soon.story}
      members={members}
      me={me}
      page={{ ...state.data, isResting: state.data.isResting || rests, hasRoomForOwn }}
      flow={flow}
    />
  )
}

const hasLentIn = (state: StoriesAloud[0]) => state.show === 'ready' && state.data.hasLent

function NotYet({ isNever, own }: { isNever: boolean; own: Own }) {
  return <Choice hasStandard own={own} isOff is={isNever ? 'never' : 'busy'} />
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
  page: StoriesAloudPage & { hasRoomForOwn: boolean }
  flow: StoriesAloud[1]
}

/** Only what isn't there yet. One that didn't work can be asked for again. */
function Offers({ story, items, page: { hasLent, doing, isResting, hasRoomForOwn }, flow }: OffersProps) {
  const isThere = (kind: 'standard' | 'copied') =>
    items.some(({ reading: { voice, status } }) => voice.kind === kind && status !== 'failed')
  const isWorking = doing.is === 'working'
  return (
    <Choice
      hasStandard={!isThere('standard')}
      own={ownOf(story.isMine && hasLent && !isThere('copied'), hasRoomForOwn && items.length === 0)}
      isOff={isWorking}
      isResting={isResting}
      is={isWorking && doing.turnId === story.turnId ? 'busy' : 'open'}
      ask={(voice) => void flow.ask(story, voice)}
    />
  )
}

interface ChoiceProps {
  hasStandard: boolean
  own: Own
  isOff: boolean
  isResting?: boolean
  /** `never`: there is nothing to read. It says so, and takes no less room. */
  is: 'open' | 'busy' | 'never'
  ask?: (voice: 'standard' | 'own') => void
}

function Choice({ hasStandard, own, isOff, isResting = false, is, ask }: ChoiceProps) {
  const [{ words: copy, langs }] = useLanguage()
  const { standard } = copy.aloud.here
  const look = `big quiet ${is === 'busy' ? 'in-a-moment' : ''}`
  return (
    <>
      {is === 'busy' && (
        <p role="status" className="unseen">
          {copy.aloud.going}
        </p>
      )}
      {is === 'never' && (
        <div className="where-a-button-was">
          <Trouble why="not_this_one" />
        </div>
      )}
      {hasStandard && is !== 'never' && (
        <button
          className={look}
          {...offWhile({ isWorking: isOff, isResting })}
          onClick={() => ask?.('standard')}
          lang={langs.aloud.here.standard}
          data-step="story.read-standard"
        >
          {is === 'busy' ? copy.aloud.going : standard}
        </button>
      )}
      <InOwnVoice
        own={is === 'never' && own === 'offered' ? 'room' : own}
        isOff={isOff}
        isResting={isResting}
        isBusy={is === 'busy'}
        ask={() => ask?.('own')}
      />
    </>
  )
}

function Trouble({ why }: { why: StoryAloudTrouble }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <>
      <p role="alert" lang={langs.aloud.here.trouble[why]} data-step="story.trouble">
        {copy.aloud.here.trouble[why]}
      </p>
      {why === 'needs_my_yes' && (
        <Link to="/me" className="big quiet" data-step="story.say-yes">
          {copy.me.open}
        </Link>
      )}
    </>
  )
}
