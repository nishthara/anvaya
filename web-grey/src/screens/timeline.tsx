import type { Entry } from '@anvaya/shared'
import { useTimeline, whoHas } from '../../../web/src/flows'
import type { TimelineItem, TimelinePage } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { whenOf } from '../dates'
import { CameBack } from '../parts/came-back'
import { DaysFound, FindDay, NoDays } from '../parts/find-day'
import { Icon } from '../parts/icons'
import { Older } from '../parts/older'
import { NotNow, Page } from '../parts/page'
import { TimelineCard } from '../parts/timeline'
import { Link } from '../router'

type Flow = ReturnType<typeof useTimeline>[1]
type Search = TimelinePage['search']

/** Everything that reached somebody, and what they keep for themselves. */
export function TimelineScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useTimeline()
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { more } = state.data
  return (
    <Page title={copy.time.title} back="/me" bar>
      <p className="soft">{copy.time.text}</p>
      <Link to="/post?only=me" className="big" lang={langs.post.onlyMe.open} data-step="post.open-only-me">
        {copy.post.onlyMe.open}
      </Link>
      <Link to="/me/memory" className="big quiet" data-step="memory.open">
        {copy.memory.open}
      </Link>
      <Link to="/me/only-mine" className="plain" lang={langs.time.onlyMine.open} data-step="timeline.only-mine">
        {copy.time.onlyMine.open}
      </Link>
      <FindDay find={(search) => void flow.find(search)} />
      <Shown page={state.data} flow={flow} />
      <Older more={more} show={() => void flow.more()} />
      <CameBack more={more} show={() => void flow.more()} />
    </Page>
  )
}

function Shown({ page, flow }: { page: TimelinePage; flow: Flow }) {
  const copy = useWords()
  const { timeline, search, me, members } = page
  return (
    <section className="col">
      <DaysFound page={page} flow={flow} />
      <NoDays page={page} none={copy.time.none} />
      <ol className="col roomy">
        {timeline.map((item) => (
          <Mine key={item.entry.id} item={item} by={search.by} seen={{ me: me.id, circle: { members } }} />
        ))}
      </ol>
    </section>
  )
}

interface MineProps {
  item: TimelineItem
  by: Search['by']
  seen: Pick<Parameters<typeof TimelineCard>[0], 'me' | 'circle'>
}

function Mine({ item, by, seen }: MineProps) {
  const [{ tag }] = useLanguage()
  const { entry } = item
  return (
    <TimelineCard
      {...seen}
      {...whenOf(entry, by, tag)}
      list="/me/timeline"
      item={item}
      isPrivate={whoHas(entry) !== 'shared'}
      who={<Who entry={entry} />}
    />
  )
}

/** In words, and never only by how the card looks. */
function Who({ entry }: { entry: Entry }) {
  const [{ words: copy, langs }] = useLanguage()
  const who = whoHas(entry)
  const names = entry.circles.map(({ name }) => name)
  const { only_me, not_yet, shared, left } = copy.time.who
  const said = { only_me, not_yet, shared: names.length > 0 ? shared({ names }) : left }[who]
  return (
    <span className="who" lang={langs.time.who[who]} data-step="timeline.who">
      <Icon name={who === 'shared' ? 'circles' : 'lock'} />
      <span className="grow">{said}</span>
    </span>
  )
}
