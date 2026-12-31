import type { ThreadCard } from '@anvaya/shared'
import { nameIn } from '../../../web/src/flows'
import type { GatheringPage } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Link } from '../router'

/** The story it began with, and those that came of it. */
export function LedTo({ page: { startedFrom, ledTo, members } }: { page: GatheringPage }) {
  const copy = useWords()
  return (
    <>
      {startedFrom && <Others title={copy.gathering.startedFrom} cards={[startedFrom]} members={members} />}
      {ledTo.length > 0 && <Others title={copy.gathering.ledTo} cards={ledTo} members={members} />}
    </>
  )
}

type OthersProps = { title: string; cards: ThreadCard[] } & Pick<GatheringPage, 'members'>
function Others({ title, cards, members }: OthersProps) {
  const copy = useWords()
  return (
    <section className="col">
      <h2>{title}</h2>
      {cards.map((card) => (
        <Link key={card.id} to={`/threads/${card.id}`} className="card outlined" data-step="gathering.link">
          {card.title ??
            card.readAloud?.text ??
            card.question ??
            copy.gathering.storyBy({ name: nameIn(members, card.teller) ?? copy.somebody })}
        </Link>
      ))}
    </section>
  )
}
