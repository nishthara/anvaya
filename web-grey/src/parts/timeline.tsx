import type { Circle, Entry, ForChild, GatheringCard, Letter, Media, Named, PersonId, Post } from '@anvaya/shared'
import type { ReactNode } from 'react'
import { nameIn, pictureIn } from '../../../web/src/flows'
import type { TimelineItem } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said } from '../copy'
import { arrived, happenedOn } from '../dates'
import { Link } from '../router'
import { cameFrom } from '../way-back'
import { CardPicture } from './card-picture'
import { CheckNote } from './check-note'
import { Face, whoJoined } from './face'
import { kindOfLatest } from './latest'

interface Card {
  to: string
  from: string
  text: string | null
  note: string
  /** A letter for one person, for whoever looks or from them. Others may look on, so it shows nothing of what is in it, nor of its check. */
  toOne?: 'mine' | 'theirs'
}
interface Seen {
  item: TimelineItem
  /** For what they call each other. */
  circle: Pick<Circle, 'members'>
  me: PersonId
}
interface CardProps extends Seen {
  /** The page with this list, where they come back to. */
  list: string
  /** Beside it, when that isn't the day it arrived. */
  when?: string
  /** Where it is from, in Just me. */
  who?: ReactNode
  /** Nobody else has it. */
  isPrivate?: boolean
}

/** One card, beside the day when it arrived. */
export function TimelineCard({ list, when, who, isPrivate = false, ...seen }: CardProps) {
  const [{ words: copy, tag }] = useLanguage()
  const { entry } = seen.item
  const card = cardOf(seen, copy, tag)
  if (!card) return null
  const { check, forChild } = checkOf(entry)
  return (
    <li className="entry" id={entry.id}>
      <span className="when">{when ?? arrived(entry.arrivedAt, copy.dates, tag)}</span>
      <div className="col">
        <Link
          to={cameFrom(card.to, `${list}?at=${entry.id}`)}
          className={['card', isPrivate && 'outlined', card.toOne && 'sealed'].filter(Boolean).join(' ')}
          data-step="circle.card"
        >
          <From {...seen} from={card.from} forChild={card.toOne ? undefined : forChild} />
          {card.text && <span className="quote short">{card.text}</span>}
          {!card.toOne && <CardPicture entry={entry} />}
          <Note {...card} />
          {who}
        </Link>
        {/* Whoever wrote to one person reads it on the page after sending, and on the letter's own. */}
        {!card.toOne && <CheckNote check={check} forChild={forChild !== undefined} />}
      </div>
    </li>
  )
}

function Note({ note, toOne }: Pick<Card, 'note' | 'toOne'>) {
  const [{ langs }] = useLanguage()
  if (!note) return null
  return (
    <span className="small soft" lang={toOne === 'theirs' ? langs.toOne.onlyFor : undefined}>
      {note}
    </span>
  )
}

function From({ item, circle: { members }, from, forChild }: Seen & { from: string; forChild: ForChild | undefined }) {
  const copy = useWords()
  const { personId, name } = item.entry.from
  return (
    <span className="row">
      <Face
        who={whoJoined(members, personId)}
        name={name ?? '?'}
        picture={pictureIn(members, personId)}
        size="small-face"
      />
      <span className="grow small soft">
        {from}
        {forChild && ` · ${copy.forChild({ name: forChild.name })}`}
      </span>
      {item.isNew && <b className="small">{copy.circle.new}</b>}
    </span>
  )
}

const checkOf = ({ post, letter, memory, gathering }: Entry) =>
  post ?? letter ?? { check: memory?.check, forChild: gathering?.forChild }

function cardOf(seenBy: Seen, copy: Said, tag: string): Card | null {
  const {
    item: { entry },
    circle: { members },
    me,
  } = seenBy
  const isMine = entry.from.personId === me
  const from = isMine ? null : (nameIn(members, entry.from) ?? copy.somebody)
  const { post, letter, memory, turn, gathering } = entry
  const within = isMine ? '' : `?${new URLSearchParams(entry.circles.map(({ id }) => ['in', id])).toString()}`
  const replied = whoReplied(entry, seenBy, copy)
  if (post)
    return {
      to: `/posts/${post.id}${within}`,
      from: from ?? copy.thing.you,
      text: post.text,
      note: together(replied, aboutPost(post, copy, tag)),
    }
  if (letter) {
    const about = aboutLetter(letter, from, seenBy, copy)
    return { to: `/letters/${letter.id}${within}`, ...about, note: together(replied, about.note) }
  }
  if (memory) {
    const about = aboutMemory(memory, from, copy, tag)
    return { to: `/memories/${memory.id}${within}`, ...about, note: together(replied, about.note) }
  }
  if (turn && gathering) return { to: `/threads/${turn.threadId}`, ...aboutGathering(gathering, members, me, copy) }
  return null
}

const together = (...parts: string[]) => parts.filter(Boolean).join(' · ')
/** As on the card of a question, nothing for what they said themselves. */
function whoReplied({ lastReply }: Entry, { me, circle: { members } }: Seen, copy: Said): string {
  if (!lastReply || lastReply.from.personId === me) return ''
  return copy.gathering.latest.reply({ name: nameIn(members, lastReply.from) ?? copy.somebody })
}

function aboutLetter({ text, media, to }: Letter, from: string | null, { circle, me }: Seen, copy: Said) {
  const { thing, home, toOne } = copy
  const letter = { from: from === null ? thing.yourLetter : thing.letterFrom({ name: from }) }
  if (to === null) return { ...letter, text, note: filesOf(media, thing) }
  const name = nameIn(circle.members, to) ?? copy.somebody
  return to.personId === me
    ? { ...letter, text: null, note: home.onlyForYou, toOne: 'mine' as const }
    : { ...letter, text: null, note: toOne.onlyFor({ name }), toOne: 'theirs' as const }
}

type MemoryCard = NonNullable<Entry['memory']>
const aboutMemory = ({ title, happened }: MemoryCard, from: string | null, { thing }: Said, tag: string) => ({
  from: from === null ? thing.yourMemory : thing.memoryBy({ name: from }),
  text: title,
  note: happened ? happenedOn(happened, tag) : '',
})

function aboutGathering(card: GatheringCard, members: Circle['members'], me: PersonId, copy: Said) {
  const nameOf = (who: Named) => nameIn(members, who) ?? copy.somebody
  const { askedBy, teller, title, question, waitingFor, sides, latest } = card
  const to = nameOf(teller)
  const waitsForMe = waitingFor.some((one) => one.teller.personId === me)
  const waits = waitsForMe
    ? [copy.gathering.waitsForYou({ name: nameOf(askedBy) })]
    : waitingFor.map((one) => copy.gathering.waitingFor({ name: nameOf(one.teller) }))
  const isMine = latest.from.personId === me
  const said = isMine ? null : copy.gathering.latest[kindOfLatest(latest)]({ name: nameOf(latest.from) })
  return {
    from: askedBy.personId === me ? copy.listen.youAsked({ to }) : copy.listen.asks({ from: nameOf(askedBy), to }),
    text: title ?? question ?? copy.circle.spoken,
    note: [...waits, said, sides > 0 && copy.gathering.sides({ count: sides })].filter(Boolean).join(' · '),
  }
}

export const aboutPost = ({ happened, media, changed }: Post, copy: Said, tag: string) =>
  [happened && happenedOn(happened, tag), filesOf(media, copy.thing), changed && copy.thing.changed]
    .filter(Boolean)
    .join(' · ')

/** Such as "2 pictures · A voice". */
function filesOf(media: Media[], thing: Said['thing']): string {
  const kinds = [...new Set(media.map(({ kind }) => kind))]
  return kinds.map((kind) => thing.media[kind]({ count: media.filter((one) => one.kind === kind).length })).join(' · ')
}
