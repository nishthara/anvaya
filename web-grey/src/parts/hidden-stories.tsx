import type { Circle, CircleId, TurnId } from '@anvaya/shared'
import { nameIn, oneOf, useShowingMine, whomToContact } from '../../../web/src/flows'
import type { GatheringPage, HiddenStoriesPage, useHiddenStories } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { dayOf } from '../dates'
import { Link } from '../router'
import { Older } from './older'
import { PartNotNow } from './opens'

type Page = Pick<GatheringPage, 'me' | 'members' | 'circleId' | 'circleName'>

interface HiddenProps {
  id: TurnId
  page: Page
  again: () => void
}

/** It can be shown again while they read this, and then that is said in the same place. */
export function HiddenAtFirst({ isBack, ...rest }: HiddenProps & { isBack: boolean }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <div className="one-place">
      <div className={isBack ? 'only-room' : undefined}>
        <StoryIsHidden {...rest} />
      </div>
      {isBack && (
        <p role="status" className="card" lang={langs.takenDown.story.back} data-step="story.back">
          {copy.takenDown.story.back}
        </p>
      )}
    </div>
  )
}

/** For whoever told it, and only for them. Never who hid it, but everybody who can show it again. */
export function StoryIsHidden({ id, page, again }: HiddenProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const { me, members, circleId, circleName } = page
  const words = copy.takenDown.story
  const runsIt = members.some((one) => one.id === me.id && one.role === 'core')
  const people = runsIt ? [] : whomToContact(members, me.id)
  const [first, ...more] = people.map(({ name }) => name)
  return (
    <section className="card col" lang={langs.takenDown.story.mine} data-step="story.hidden">
      <p>{circleName === null ? words.done : words.mine({ circle: circleName })}</p>
      {runsIt && <ShowMine id={id} circleId={circleId} again={again} />}
      {first !== undefined && (
        <p>
          {more.length === 0 ? words.contactOne({ name: first }) : words.contact({ names: oneOf([first, ...more]) })}
        </p>
      )}
      {people.map(({ id: personId, name }) => (
        <Link
          key={personId}
          to={`/post?circle=${circleId}&person=${personId}`}
          className="big quiet"
          lang={langs.toOne.write ?? tag}
          data-step="story.contact"
        >
          {copy.toOne.write({ name })}
        </Link>
      ))}
    </section>
  )
}

interface ShowProps {
  id: TurnId
  page: Pick<HiddenStoriesPage, 'doing' | 'trouble'>
  show: () => void
}
function Show({ id, page: { doing, trouble }, show }: ShowProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const words = copy.takenDown.story
  return (
    <>
      <p role="alert" lang={trouble ? (langs.takenDown.story.trouble[trouble.why] ?? tag) : undefined}>
        {trouble?.of === id && words.trouble[trouble.why]}
      </p>
      <button
        className="big quiet"
        disabled={doing === 'working'}
        onClick={show}
        lang={langs.takenDown.story.show}
        data-step="hidden.show"
      >
        {words.show}
      </button>
    </>
  )
}

/** There from the start, so nothing moves under a finger. */
function ShowMine({ id, circleId, again }: { id: TurnId; circleId: CircleId; again: () => void }) {
  const [showing, flow] = useShowingMine(id, circleId)
  const show = () => {
    void flow.showAgain().then((isBack) => {
      if (isBack) again()
    })
  }
  return <Show id={id} page={showing} show={show} />
}

interface HiddenStoriesProps {
  circle: Circle
  state: ReturnType<typeof useHiddenStories>[0]
  flow: ReturnType<typeof useHiddenStories>[1]
}

/** On "Look after this circle", and nothing when none is hidden. */
export function HiddenStories({ circle: { members }, state, flow }: HiddenStoriesProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  // Nobody lets them run it any more, and the page around it says so.
  if (state.show === 'not_found' || state.show === 'gone') return null
  if (state.show !== 'ready') return <PartNotNow show={state.show} again={() => void flow.open()} />
  if (state.data.stories.length === 0) return null
  const words = copy.takenDown.story
  return (
    <section className="col" lang={langs.takenDown.story.title}>
      <h2>{words.title}</h2>
      <ul className="col">
        {state.data.stories.map(({ turnId, teller, toldAt, isBack }) => (
          <li key={turnId} className="card outlined" data-step="hidden.story">
            <b>{words.from({ name: nameIn(members, teller) ?? copy.somebody })}</b>
            <span className="small soft">{dayOf(toldAt)(langs.takenDown.story.title ?? tag)}</span>
            {isBack ? (
              <p role="status" lang={langs.takenDown.story.back} data-step="hidden.back">
                {words.back}
              </p>
            ) : (
              <Show id={turnId} page={state.data} show={() => void flow.showAgain(turnId)} />
            )}
          </li>
        ))}
      </ul>
      <Older more={state.data.more} show={() => void flow.more()} />
    </section>
  )
}
