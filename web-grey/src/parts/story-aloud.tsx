import type { CircleId, ReadingId, TurnId } from '@anvaya/shared'
import { readableOf, useStoriesAloud } from '../../../web/src/flows'
import type { GatheringPage, Part, ReadableStory, StoriesAloudPage, useGathering } from '../../../web/src/flows'
import { useLanguage } from '../copy'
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

/** A story read by AI: what there is, and having it read. It costs money, so nothing is asked for without a tap. */
export function StoryAloud({ part, page: { me, members }, aloud: [state, flow] }: StoryAloudProps) {
  const [{ words: copy, langs }] = useLanguage()
  if (state.show !== 'ready' || !part.story) return null
  const turnId = part.story.id
  const page = state.data
  const items = page.readings.filter(({ reading: { what } }) => what.kind === 'story' && what.turnId === turnId)
  const readable = readableOf(part, members, me.id)
  if (items.length === 0 && !readable) return null
  const { doing } = page
  return (
    <section className="col" data-step="story.aloud">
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
      {readable && <Offers story={readable} items={items} page={page} flow={flow} />}
      {doing.is === 'asked' && doing.turnId === turnId && doing.inStandard && (
        <p role="status" className="card" lang={langs.aloud.inStandard}>
          {copy.aloud.inStandard}
        </p>
      )}
      <Trouble doing={doing} turnId={turnId} />
    </section>
  )
}

interface OffersProps {
  story: ReadableStory
  items: StoriesAloudPage['readings']
  page: StoriesAloudPage
  flow: StoriesAloud[1]
}

/** Only what isn't there yet. One that didn't work can be asked for again. */
function Offers({ story, items, page: { hasLent, doing }, flow }: OffersProps) {
  const [{ words: copy, langs }] = useLanguage()
  const isThere = (kind: 'standard' | 'copied') =>
    items.some(({ reading: { voice, status } }) => voice.kind === kind && status !== 'failed')
  const isWorking = doing.is === 'working'
  const { read, own, ownText } = copy.aloud.here
  return (
    <>
      {!isThere('standard') && (
        <button
          className="big quiet"
          disabled={isWorking}
          onClick={() => void flow.ask(story, 'standard')}
          lang={langs.aloud.here.read}
          data-step="story.read"
        >
          {isWorking && doing.turnId === story.turnId ? copy.aloud.going : read}
        </button>
      )}
      {story.isMine && hasLent && !isThere('copied') && (
        <div className="col tight" lang={langs.aloud.here.own}>
          <button
            className="big quiet"
            disabled={isWorking}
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

function Trouble({ doing, turnId }: { doing: StoriesAloudPage['doing']; turnId: TurnId }) {
  const [{ words: copy, langs }] = useLanguage()
  const why = doing.is === 'refused' && doing.turnId === turnId ? doing.why : null
  return (
    <p role="alert" lang={why ? langs.aloud.here.trouble[why] : undefined}>
      {why && copy.aloud.here.trouble[why]}
    </p>
  )
}
