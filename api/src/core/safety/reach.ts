import { isToldAtOnce } from '@anvaya/shared'
import type { Input, PersonId, SafetyCategory, SafetyThing } from '@anvaya/shared'
import type { Can } from '../../access/can'
import { seriousnessOf } from '../../access/decided'
import { isName } from '../../access/names'
import { isPictureIn, partOf } from '../../access/prints'
import { readsWords } from '../../access/seeing-tags'
import { shareACircle } from '../../access/still-in'
import { tookItDown } from '../../access/taken-down'
import { titleFor } from '../../access/title'
import type { DatabasePort } from '../../integrations/ports'
import { hadIt, hasButForReport } from './had'
import { printsOf, readThing } from './things'
import { hasSaidOfNewest } from './what-they-say'

/** What somebody has said of it before, and of which words. */
interface Before {
  category: SafetyCategory
  content: string
}
/** `these_words`: only about those that they saw. `as_before`: nothing new is said. */
type MayReport = 'yes' | 'these_words' | 'as_before' | 'not_found'

/** What reached somebody, so that they may report it. */
export function createReach(db: DatabasePort, can: Can, linkSecret: string) {
  /**
   * Whoever has reported it can say something more serious of the same words, also when they don't see them any more.
   * What was written since they can report anew if it would reach them. It is only hidden from them by their own report.
   */
  async function mayReport(
    by: PersonId,
    { what, category }: Input<'report'>,
    before: Before | null,
  ): Promise<MayReport> {
    if (before === null) return (await hasReached(by, what)) ? 'yes' : 'not_found'
    const isMore = seriousnessOf(category) > seriousnessOf(before.category)
    const isSaidOfThese = before.content === (await partNow(what, category))
    if (isSaidOfThese && isMore) return 'these_words'
    if (isSaidOfThese && !isName(what)) return 'as_before'
    return maySayOfOthers(by, { what, category }, isMore)
  }

  async function maySayOfOthers(
    by: PersonId,
    { what, category }: Input<'report'>,
    isMore: boolean,
  ): Promise<MayReport> {
    if ((isMore && !isToldAtOnce(category)) || (await reachesNow(by, what))) return 'yes'
    return isMore || isName(what) ? 'not_found' : 'as_before'
  }

  async function reachesNow(by: PersonId, what: SafetyThing): Promise<boolean> {
    return (await hasReached(by, what)) || hasButForReport(db, by, what)
  }

  async function partNow(what: SafetyThing, category: SafetyCategory): Promise<string | null> {
    const seen = await readThing(db, what, 'shown')
    return seen && partOf(await printsOf(linkSecret, seen), category)
  }

  /** Of a person, and there is a picture of them to say it of. */
  async function isOfItsPicture(by: PersonId, { what, category }: Input<'report'>): Promise<boolean> {
    if (what.kind !== 'person') return false
    const seen = await readThing(db, what, 'shown')
    // Once it is closed, whoever had said something of it goes on speaking of that.
    const prints = (await hasSaidOfNewest(db, what, by)) ?? (seen && (await printsOf(linkSecret, seen)))
    return prints !== null && isPictureIn(prints, partOf(prints, category))
  }

  async function hasReached(personId: PersonId, what: SafetyThing): Promise<boolean> {
    return (await reaches(personId, what)) || (await hadIt(db, personId, what)) || tookItDown(db, personId, what.id)
  }

  async function reaches(personId: PersonId, { kind, id }: SafetyThing): Promise<boolean> {
    const caller = { kind: 'member', personId } as const
    if (kind === 'post') return (await can(caller, 'see_post', { kind, id })) || can(caller, 'see_reply', { kind, id })
    if (kind === 'letter') return can(caller, 'see_letter', { kind, id })
    if (kind === 'memory') return can(caller, 'see_memory', { kind, id })
    if (kind === 'turn') return can(caller, 'hear', { kind, id })
    if (kind === 'circle') return can(caller, 'see_circle', { kind, id })
    if (kind === 'thread') return (await can(caller, 'hear', { kind, id })) && readsTitle(db, personId, id)
    if (kind === 'tag') return readsWords(db, personId, id)
    return shareACircle(db, personId, id)
  }

  return { mayReport, isOfItsPicture }
}

/** One that somebody else gave. */
const readsTitle = async (db: DatabasePort, personId: PersonId, threadId: string): Promise<boolean> =>
  (
    await db.query(`select 1 from thread where id = $1 and titled_by <> $2 and ${titleFor('$2')} = title`, [
      threadId,
      personId,
    ])
  ).length > 0
