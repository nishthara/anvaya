import type { Entry, Member, NewsItem, PersonId } from '@anvaya/shared'
import { isOnlyFor, nameIn } from '../../web/src/flows'
import type { NewThing } from '../../web/src/flows'
import type { Said } from './copy'

/** How home names something new. What was written stays unsaid: somebody may be looking on. */
export interface NewLine {
  to: string
  step: string | undefined
  title: string
  /** Which circle it came in, or that it is for them alone. */
  where: string
  /** What a tap does. */
  open: string
}
interface Looking {
  me: PersonId
  members: Member[]
}

export const newLine = (one: NewThing, looking: Looking, copy: Said, isFirst = false): NewLine =>
  one.is === 'said' ? lineOfSaid(one.said, copy, isFirst) : lineOfShared(one.entry, looking, copy)

const STEPS = { story: 'home.new-answer', question: 'home.new-question', reply: undefined }

function lineOfSaid(item: NewsItem, copy: Said, isFirst: boolean) {
  const { kind, sideOf, from, threadId, circleName, forChild } = item
  const isQuestion = kind === 'question'
  const said = isFirst && kind === 'story' ? copy.home.answered : copy.home.news[kind]
  return {
    // A question is answered where it is heard. Whoever wasn't asked just sees it there.
    to: `/threads/${threadId}${isQuestion ? '/tell' : ''}`,
    step: STEPS[kind],
    title: (sideOf ? copy.gathering.side : said)({ name: from.name ?? copy.somebody }),
    where: together(circleName, forChild && copy.forChild({ name: forChild.name })),
    open: openOf(item, copy),
  }
}

function openOf({ kind, isWritten }: NewsItem, { home }: Said): string {
  if (kind === 'question') return home.hearQuestion
  return isWritten ? home.read : home.listen
}

function lineOfShared(entry: Entry, { me, members }: Looking, copy: Said): NewLine {
  const { post, letter, circles } = entry
  const name = nameIn(members, entry.from) ?? copy.somebody
  const forChild = (post ?? letter)?.forChild
  const names = [...circles.map((circle) => circle.name), forChild && copy.forChild({ name: forChild.name })]
  return {
    ...whatCame(entry, name, copy),
    where: isOnlyFor(me, entry) ? copy.home.onlyForYou : together(...names),
    open: copy.home.open,
  }
}

function whatCame({ post, letter, memory, circles }: Entry, name: string, { home, thing }: Said) {
  if (letter) return { to: `/letters/${letter.id}`, step: 'home.new-letter', title: thing.letterFrom({ name }) }
  // The thing itself doesn't say which circles somebody else's is in.
  const within = `?${new URLSearchParams(circles.map((circle) => ['in', circle.id])).toString()}`
  if (memory) {
    return { to: `/memories/${memory.id}${within}`, step: 'home.new-memory', title: thing.memoryBy({ name }) }
  }
  return { to: `/posts/${post?.id ?? ''}${within}`, step: 'home.new-post', title: home.shared({ name }) }
}

const together = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
