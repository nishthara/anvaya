import type { Child, OnShelf, TurnId } from '@anvaya/shared'
import { offWhile, useChildren } from '../../../web/src/flows'
import type { useShelf } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link } from '../router'
import { Opens, PartNotNow } from './opens'

const lookAt = (childId: Child['id'], turnId: TurnId) => `/children/${childId}/stories/${turnId}`

/** On a story, for whoever looks after a child here. */
export function OntoAShelf({ storyId }: { storyId: TurnId }) {
  const [{ words: copy, langs }] = useLanguage()
  const [state] = useChildren()
  if (state.show !== 'ready') return null
  const { children } = state.data
  const [first] = children
  if (!first) return null
  if (children.length === 1) {
    return (
      <Link to={lookAt(first.id, storyId)} className="big quiet" data-step="shelf.choose">
        {copy.shelf.choose({ name: first.name })}
      </Link>
    )
  }
  return (
    <details className="help">
      <summary lang={langs.shelf.chooseOne} data-step="shelf.choose">
        {copy.shelf.chooseOne}
      </summary>
      <div className="chips">
        {children.map(({ id, name }) => (
          <Link key={id} to={lookAt(id, storyId)} className="chip" data-step="shelf.child">
            {name}
          </Link>
        ))}
      </div>
    </details>
  )
}

interface ShelfProps {
  child: Child
  shelf: ReturnType<typeof useShelf>
}

/** What this child finds, as their adult sees it. The child can't open a changed story, so that one shows by itself. */
export function ShelfOf({ child, shelf }: ShelfProps) {
  const copy = useWords()
  const [state] = shelf
  const isUrgent = state.show === 'ready' && state.data.stories.some(({ isOpen }) => !isOpen)
  return (
    <Opens title={copy.shelf.onIt} step="child.shelf" isUrgent={isUrgent}>
      <OnIt child={child} shelf={shelf} />
    </Opens>
  )
}

function OnIt({ child, shelf: [state, flow] }: ShelfProps) {
  const [{ words: copy, langs }] = useLanguage()
  if (state.show !== 'ready') return <PartNotNow show={state.show} again={() => void flow.open()} />
  const { stories, isBusy, isResting, trouble } = state.data
  return (
    <>
      {stories.length === 0 && <p className="soft">{copy.shelf.none}</p>}
      {stories.map((story) => (
        <div key={story.turnId} className="card">
          <b>{story.title}</b>
          {!story.isOpen && <Changed child={child} story={story} />}
          <button
            className="plain"
            {...offWhile({ isWorking: isBusy, isResting })}
            onClick={() => void flow.takeOff(story.turnId)}
            data-step="shelf.off"
          >
            {copy.shelf.off}
          </button>
        </div>
      ))}
      <p role="alert" lang={trouble ? langs.shelf.trouble[trouble] : undefined}>
        {trouble && copy.shelf.trouble[trouble]}
      </p>
    </>
  )
}

function Changed({ child: { id, name }, story: { turnId } }: { child: Child; story: OnShelf }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <>
      <p className="soft" lang={langs.shelf.changed}>
        {copy.shelf.changed({ name })}
      </p>
      <Link to={lookAt(id, turnId)} className="big quiet" data-step="shelf.again">
        {copy.shelf.again}
      </Link>
    </>
  )
}
