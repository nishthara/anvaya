import type { PostingState, SharedThing, usePosting } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said } from '../copy'
import { onDay } from '../../../web-grey/src/dates'
import { Opens, StoppedNote, StopTroubleNote } from '../parts/calm'
import { CheckNote } from '../parts/check-note'
import { Page } from '../parts/page'
import { NotToThem, WhoIsIt } from '../parts/to-whom'
import { Link } from '../../../web-grey/src/router'

type Shared = Extract<PostingState, { show: 'shared' }>

interface Props {
  state: Shared
  flow: ReturnType<typeof usePosting>[1]
  back: string
}

/** What became of it: one post, or a letter for each circle. */
export function SharedScreen({ state, flow, back }: Props) {
  const { things, circles, reader } = state
  const copy = useWords()
  const namesOf = ({ circleIds }: SharedThing) =>
    circles.filter(({ id }) => circleIds.includes(id)).map(({ name }) => name)
  const { title, lang } = titleOf(things, useLanguage()[0], reader)
  return (
    <Page title={title} quiet={!isShared(things, reader)} heading={<span lang={lang}>{title}</span>}>
      {things.map((thing) => (
        <section key={thing.id} className="stack" data-step="post.done">
          <CheckNote check={thing.check} />
          {isWaiting(thing) && (
            <>
              <WhoIsIt state={state} isThem={flow.isThem} />
              <NotToThem state={state} isThem={flow.isThem} />
            </>
          )}
          <Waits thing={thing} flow={flow} />
          {isStillThere(thing) && (
            <Link to={thing.kind === 'post' ? `/posts/${thing.id}` : `/letters/${thing.id}`} className="plainly">
              <b>
                {thing.stopping.is === 'stopped' || isOnlyMine(thing)
                  ? copy.thing.private
                  : (toOne(thing, copy, reader) ?? copy.post.shared.with({ names: namesOf(thing) }))}
              </b>
              {thing.kind === 'letter' && isGoing(thing) && thing.landsOn && (
                <span className="small soft">
                  {copy.post.shared.lands({ day: onDay(thing.landsOn) })} {copy.post.shared.takeBack}
                </span>
              )}
              <span className="word">{copy.post.shared.see}</span>
            </Link>
          )}
        </section>
      ))}
      <Link to={things.every(isOnlyMine) ? '/me/timeline' : back} className="press" data-step="post.back">
        {copy.post.shared.done}
      </Link>
    </Page>
  )
}

/** Only then is it a good moment. */
const isShared = (things: SharedThing[], reader: Shared['reader']) =>
  things.every((thing) => isGoingOn(thing) && !isWaiting(thing) && !isRefused(thing, reader)) && things.some(isOut)
const isGoingOn = ({ circleIds, waits, stopping }: SharedThing) =>
  circleIds.length > 0 && waits.length === 0 && stopping.is !== 'stopped'

const isOut = ({ check }: SharedThing) => check === null || check.status === 'fine'

/** Never that it is shared before others can see it, or once it was stopped. */
function titleOf(
  things: SharedThing[],
  { words: copy, langs }: ReturnType<typeof useLanguage>[0],
  reader: Shared['reader'],
): { title: string; lang: string | undefined } {
  if (things.every(isOnlyMine)) return { title: copy.time.who.only_me, lang: langs.time.who.only_me }
  const titles = [copy.post.shared.title, langs.post.shared.title] as const
  const isLetter = things.some(({ kind }) => kind === 'letter')
  if (things.every(({ stopping }) => stopping.is === 'stopped')) {
    return isLetter
      ? { title: copy.mine.gone.title, lang: langs.mine.gone.title }
      : { title: titles[0].held, lang: titles[1].held }
  }
  if (things.some(({ waits }) => waits.length > 0)) return { title: copy.calm.title, lang: langs.calm.title }
  const isAnyOut = things.some(isOut)
  const [first] = things
  const one = isAnyOut && first ? toOne(first, copy, reader) : null
  if (one !== null) return { title: one, lang: undefined }
  const which = isAnyOut ? (isLetter ? 'letter' : 'post') : 'held'
  return { title: titles[0][which], lang: titles[1][which] }
}

/** They kept it for themselves, so it is not shared, and waits for nothing. */
const isOnlyMine = ({ circleIds }: SharedThing) => circleIds.length === 0

type Letter = Extract<SharedThing, { kind: 'letter' }>
const isWaiting = (thing: SharedThing) =>
  thing.kind === 'letter' && thing.only?.status === 'waits_for_you' && thing.stopping.is !== 'stopped'
/** Not once it is there, nor while it waits for their yes. */
const isGoing = (thing: Letter) => isOut(thing) && (thing.only === null || thing.only.status === 'on_its_way')

/** How far a letter to one person is. It names them, and never the circle. Null for all else. */
function toOne(thing: SharedThing, copy: Said, reader: Shared['reader']): string | null {
  if (thing.kind !== 'letter' || !thing.only) return null
  const { person, status } = thing.only
  const name = reader?.name ?? person.name ?? copy.somebody
  if (isRefused(thing, reader)) return copy.mine.status.not_delivered({ name })
  if (isOut(thing) && status === 'landed') return copy.toOne.has({ name })
  // Nothing goes while it is checked or held, or before they have said who it is.
  return isGoing(thing) ? copy.toOne.onItsWay({ name }) : copy.post.shared.with({ names: [name] })
}

/** Not theirs any more, or whoever wrote it said that this isn't them. */
const isRefused = (thing: SharedThing, reader: Shared['reader']) =>
  thing.kind === 'letter' && (thing.only?.status === 'not_delivered' || (isWaiting(thing) && reader?.may === 'no'))

/** A post that was stopped is still their own, and a letter is not. */
const isStillThere = ({ kind, stopping }: SharedThing) => kind === 'post' || stopping.is !== 'stopped'

function Waits({ thing: { id, waits, stopping }, flow }: { thing: SharedThing; flow: Props['flow'] }) {
  const stop = () => void flow.stopSharing(id)
  if (stopping.is === 'stopped') return <StoppedNote how={stopping.how} />
  const [first] = waits
  return (
    <>
      {first && <Opens at={first.opensAt} isStopping={stopping.is === 'working'} stop={stop} />}
      <StopTroubleNote why={stopping.is === 'refused' ? stopping.why : null} again={stop} />
    </>
  )
}
