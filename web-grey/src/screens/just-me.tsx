import type { Entry, PersonId } from '@anvaya/shared'
import { comesFrom, useJustMe } from '../../../web/src/flows'
import type { TimelineItem, TimelinePage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { whenOf } from '../dates'
import { OlderOnceBack } from '../parts/came-back'
import { DaysFound, FindDay, NoDays } from '../parts/find-day'
import { Icon } from '../parts/icons'
import { NotNow, Page } from '../parts/page'
import { TimelineCard } from '../parts/timeline'
import { Link } from '../router'

/** What is theirs alone, and what they added themselves. It looks like a circle and is none: nobody else is in it. */
export function JustMeScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useJustMe()
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { timeline, more, search, me, members } = state.data
  return (
    <Page
      title={copy.justMe.title}
      heading={<span lang={langs.justMe.title}>{copy.justMe.title}</span>}
      className="just-me"
      back="/"
      bar
    >
      <p lang={langs.justMe.onlyYou}>{copy.justMe.onlyYou}</p>
      <p className="soft" lang={langs.justMe.text}>
        {copy.justMe.text}
      </p>
      <Link to="/post?only=me" className="big" lang={langs.post.onlyMe.open} data-step="post.open-only-me">
        {copy.post.onlyMe.open}
      </Link>
      <Link to="/me/memory" className="big quiet" data-step="memory.open">
        {copy.memory.open}
      </Link>
      <FindDay find={(wanted) => void flow.find(wanted)} />
      <section className="col">
        <DaysFound page={state.data} flow={flow} />
        <NoDays page={state.data} none={copy.justMe.none} />
        <ol className="col roomy">
          {timeline.map((item) => (
            <Mine key={item.entry.id} item={item} by={search.by} me={me.id} members={members} />
          ))}
        </ol>
      </section>
      <OlderOnceBack timeline={timeline} more={more} show={() => void flow.more()} />
    </Page>
  )
}

interface MineProps extends Pick<TimelinePage, 'members'> {
  item: TimelineItem
  by: TimelinePage['search']['by']
  me: PersonId
}
function Mine({ item, by, me, members }: MineProps) {
  const [{ tag }] = useLanguage()
  const isAlone = ['only_me', 'not_yet'].includes(comesFrom(item.entry, me))
  return (
    <TimelineCard
      {...whenOf(item.entry, by, tag)}
      {...{ item, me, circle: { members }, isPrivate: isAlone }}
      list="/just-me"
      who={<From entry={item.entry} me={me} />}
    />
  )
}

/** In words, and never only by how the card looks. */
function From({ entry, me }: { entry: Entry; me: PersonId }) {
  const [{ words, langs }] = useLanguage()
  const is = comesFrom(entry, me)
  const circles = entry.circles.map(({ name }) => name)
  const said = {
    only_me: [words.time.who.only_me, langs.time.who.only_me],
    not_yet: [words.time.who.not_yet, langs.time.who.not_yet],
    from: [words.justMe.from({ circles }), langs.justMe.from],
    also_in: [words.justMe.alsoIn({ circles }), langs.justMe.alsoIn],
    between_two: [words.justMe.betweenTwo, langs.justMe.betweenTwo],
    in_none: [words.justMe.inNone, langs.justMe.inNone],
  }[is]
  return (
    <span className="who" lang={said[1]} data-step="just-me.from">
      <Icon name={is === 'from' || is === 'also_in' ? 'circles' : 'lock'} />
      <span className="grow">{said[0]}</span>
    </span>
  )
}
