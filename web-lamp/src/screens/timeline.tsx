import type { Entry } from '@anvaya/shared'
import type { ReactNode } from 'react'
import { useTimeline, whoHas } from '../../../web/src/flows'
import type { TimelinePage } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { whenOf } from '../../../web-grey/src/dates'
import { DaysFound, FindDay, NoDays } from '../parts/find-day'
import { Phase } from '../parts/lit'
import { Older } from '../parts/older'
import { ListNotNow, NotNow, Page } from '../parts/page'
import { Thread } from '../parts/thread'
import { figureOf } from '../puppets/who'
import { Link } from '../../../web-grey/src/router'

type Flow = ReturnType<typeof useTimeline>[1]

/** Everything that reached somebody, and what they keep for themselves. */
export function TimelineScreen({ opened }: { opened: { from: string; it: ReactNode } | null }) {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useTimeline()
  if (state.show !== 'ready') {
    const isNot = { show: state.show, again: () => void flow.open() }
    if (!opened) return <NotNow {...isNot} />
    // The same page as below, so what was opened beside the list goes on.
    return (
      <Page title={copy.time.title} opened={opened}>
        <ListNotNow {...isNot} />
      </Page>
    )
  }
  const { more } = state.data
  return (
    <Page
      title={copy.time.title}
      back="/me"
      whoIfRoom={figureOf({ id: state.data.me.id, callName: null })}
      scene={<p>{copy.time.text}</p>}
      opened={opened}
    >
      <Link to="/post?only=me" className="press" lang={langs.post.onlyMe.open} data-step="post.open-only-me">
        {copy.post.onlyMe.open}
      </Link>
      <Link to="/me/memory" className="press other" data-step="memory.open">
        {copy.memory.open}
      </Link>
      <FindDay find={(search) => void flow.find(search)} />
      <Shown page={state.data} flow={flow} />
      <Older more={more} show={() => void flow.more()} />
    </Page>
  )
}

function Shown({ page, flow }: { page: TimelinePage; flow: Flow }) {
  const [{ words: copy, tag }] = useLanguage()
  const { timeline, search, me, members } = page
  return (
    <section className="stack">
      <DaysFound page={page} flow={flow} />
      <NoDays page={page} none={copy.time.none} />
      <Thread
        all={timeline.map((item) => ({
          ...{ item, me: me.id, circle: { members }, who: <Who entry={item.entry} /> },
          ...whenOf(item.entry, search.by, tag),
        }))}
      />
    </section>
  )
}

/** In words, and never only by the ring. */
function Who({ entry }: { entry: Entry }) {
  const [{ words: copy, langs }] = useLanguage()
  const who = whoHas(entry)
  const names = entry.circles.map(({ name }) => name)
  const { only_me, not_yet, shared, left } = copy.time.who
  const said = { only_me, not_yet, shared: names.length > 0 ? shared({ names }) : left }[who]
  return (
    <span className="seen-by" lang={langs.time.who[who]} data-step="timeline.who">
      <Phase is={who === 'shared' ? 'full' : 'ring'} />
      <span className="grow">{said}</span>
    </span>
  )
}
