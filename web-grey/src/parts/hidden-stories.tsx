import type { Circle, CircleId, TurnId } from '@anvaya/shared'
import { nameIn, oneOf, useHiddenStories, whomToContact } from '../../../web/src/flows'
import type { GatheringPage, HiddenStoriesPage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { dayOf } from '../dates'
import { Link } from '../router'
import { Older } from './older'

type Page = Pick<GatheringPage, 'me' | 'members' | 'circleId' | 'circleName'>

/** For whoever told it, and only for them. Never who hid it, but everybody who can show it again. */
export function StoryIsHidden({ id, page, again }: { id: TurnId; page: Page; again: () => void }) {
  const [{ words: copy, langs }] = useLanguage()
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
          lang={langs.toOne.write}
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
  page: HiddenStoriesPage
  show: () => void
}
function Show({ id, page: { doing, trouble }, show }: ShowProps) {
  const [{ words: copy, langs }] = useLanguage()
  const words = copy.takenDown.story
  return (
    <>
      <p role="alert">{trouble?.of === id && words.trouble[trouble.why]}</p>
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

function ShowMine({ id, circleId, again }: { id: TurnId; circleId: CircleId; again: () => void }) {
  const [state, flow] = useHiddenStories(circleId)
  // There from the start, so nothing moves under a finger. It needs no list.
  const page: HiddenStoriesPage =
    state.show === 'ready' ? state.data : { stories: [], more: 'none', doing: 'nothing', trouble: null }
  const show = () => {
    void flow.showAgain(id).then((isBack) => {
      if (isBack) again()
    })
  }
  return <Show id={id} page={page} show={show} />
}

/** On "Look after this circle", and nothing when none is hidden. */
export function HiddenStories({ circle: { id, members } }: { circle: Circle }) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const [state, flow] = useHiddenStories(id)
  if (state.show !== 'ready' || state.data.stories.length === 0) return null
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
              <p role="status" data-step="hidden.back">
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
