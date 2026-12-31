import type { AdminCase, CircleId, PersonId, SafetyCategory } from '@anvaya/shared'
import { isOpenChildCase, isOvertaken, isSerious, seriousness } from '../../access/decided'
import { isNameKind } from '../../access/names'
import { isOneOf, isSaidByTwo } from '../../access/prints'
import { marksIn } from '../../access/seeing-memories'
import { placesOfPost } from '../../access/seeing-replies'
import type { DatabasePort } from '../../integrations/ports'
import type { Which } from '../safety'
import { isoTime } from '../time'

/** A case as the code needs it. None of this but its id is ever part of an answer. */
export interface Case {
  id: string
  what: Which
  content: string
  /** All that stood there when an admin was asked, or looked last. Null for a case from before. */
  whole: string | null
  authorId: PersonId | null
  circleIds: CircleId[]
  why: AdminCase['why']
  version: number
  about: SafetyCategory | null
  childCaseId: string | null
  /** Of a person: the name or the picture. Null when it is about all that is there. */
  part: 'name' | 'picture' | null
  /** They reported it at any time. */
  isInvolved: boolean
  inTheirCircle: boolean
  /** Its author has shared it, and it isn't open again by itself. What is about a child or an order always is here. */
  isHere: boolean
  isOpenAgain: boolean
  /** There is a newer child case about the same thing, and that one answers this too. */
  isOvertaken: boolean
}

export type NoCase = 'not_found' | 'not_yours_to_decide'

/**
 * As SQL: an admin never sees a case about something of their own, whatever the reason. Else what is missing would tell
 * them that somebody reported it. Also of a name that they typed for somebody else.
 */
export const isTheirs = (admin: string) => `(coalesce(admin_case.author_id = ${admin}, false) or exists (
  select 1 from safety_check mine where mine.thing_id = admin_case.thing_id and mine.author_id = ${admin}))`

/**
 * As SQL: the mark of every child that something was ever made for, also an answer or a side to what was asked for that
 * child, a memory with any of it in it, and a reply to any of these.
 */
export const childrenOf = (id: string) => `select unnest(was_for) from post where id = ${id}
  union ${marksIn(id)}
  union select unnest(above.was_for) from post reply join post above on above.id = reply.under_post where reply.id = ${id}
  union ${marksIn(`(select under_memory from post where id = ${id})`)}
  union select unnest(above.was_for) from post reply join letter above on above.id = reply.under_letter where reply.id = ${id}
  union select unnest(was_for) from letter where id = ${id}
  union select unnest(asked.was_for) from turn asked join thread on thread.id = asked.thread_id
         join thread near on near.gathering_id = thread.gathering_id or near.told_under = thread.id
         where near.id = ${id} or near.id = (select thread_id from turn where id = ${id})`

/** As SQL: whoever is a parent of one of them, or ever was. */
export const parentsOf = (children: string) => `select person_id from was_parent where child_mark in (${children})`

/** They reported it, whether or not they took that back, or it was ever made for a child who was ever theirs. */
const IS_INVOLVED = `($1 = any(admin_case.reported_by || admin_case.guardian_ids)
  or $1 in (${parentsOf(`select unnest(admin_case.child_marks) union ${childrenOf('admin_case.thing_id')}`)}) or exists (
  select 1 from safety_check looked where looked.thing_id = admin_case.thing_id and $1 = any(looked.reporters)))`
const IS_SHARED = `(admin_case.kind not in ('post', 'memory')
  or exists (${placesOfPost('admin_case.thing_id')})
  or exists (select 1 from memory_circle where memory_id = admin_case.thing_id)
  or exists (select 1 from taken_down where thing_id = admin_case.thing_id))`
const looksSo = (how: string) => `exists (select 1 from safety_check looked
  where looked.thing_id = admin_case.thing_id and ${isOneOf('admin_case.content', 'looked.content')} and ${how})`
const OUTLIVES = `why in ('child', 'order')`
/** Others read exactly this now. A name has a note of that, which holds also while a newer one is looked at or held. */
const IS_SEEN = `exists (select 1 from safety_check looked where looked.thing_id = admin_case.thing_id
  and case when ${isNameKind('looked.kind')} then ${isOneOf('admin_case.content', 'looked.shown_content')}
           else looked.status = 'fine' and looked.content = admin_case.content end)`
/** One person is enough for anything but the picture beside a name. */
export const IS_ENOUGH = `(part is distinct from 'picture' or ${isSaidByTwo('admin_case.thing_id', 'admin_case.content')})`
/** Somebody said something serious of it that nobody has answered, and others still see it. */
const IS_SAID_OF_OPEN = `(why = 'reported' and ${IS_SEEN} and exists (
  select 1 from safety_check looked join report said on said.check_id = looked.id
   where looked.thing_id = admin_case.thing_id and said.content = admin_case.content and not said.answered
     and ${isSerious('said.category')}) and ${IS_ENOUGH})`
/**
 * The most serious that somebody still says of it, or that they say of a file which was in it then. Only once nobody
 * says anything any more, what it was when an admin answered.
 */
export const ABOUT = `case when why <> 'reported' then about else coalesce((
  select said.category from safety_check looked join report said on said.check_id = looked.id
   where looked.thing_id = admin_case.thing_id and ${isSerious('said.category')} and (said.content = admin_case.content
     or (said.category in ('intimate', 'child_sexual') and exists (
           select 1 from report beside where beside.check_id = said.check_id and beside.content = admin_case.content
                                         and beside.paths && said.paths)))
   order by ${seriousness('said.category')} desc limit 1), about) end`
/** Not because an admin let it through, nor because one report closes nothing. */
const IS_OPEN_AGAIN = `(not ${OUTLIVES} and not ${IS_SAID_OF_OPEN} and stands is distinct from 'open' and ${IS_SEEN})`
const IS_HERE = `(${OUTLIVES} or (${IS_SHARED} and not ${IS_OPEN_AGAIN} and (${IS_SEEN} or ${looksSo(`looked.status <> 'taken_back'`)})))`
const IS_CLOSED = looksSo(`looked.status not in ('checking', 'waiting', 'too_long', 'taken_back', 'fine')`)
/** Also where they were, because a circle that is closed has nobody in it. */
const IN_THEIR_CIRCLE = `exists (
  select 1 from circle_member where person_id = $1 and circle_id = any(admin_case.circle_ids))`
const HELD_BEFORE = `(select count(*)::int from safety_check other
  where other.author_id = admin_case.author_id and other.thing_id <> admin_case.thing_id
    and other.status not in ('checking', 'waiting', 'too_long', 'taken_back', 'fine'))`

/** The name if this is about the picture, or the picture if it is about the name, and an admin is asked about that too. */
const IS_THE_OTHER = `coalesce(other.part <> admin_case.part and other.decision = 'waiting' and not other.closes_nothing and not other.is_ordered and other.why <> 'order'
  and other.content = any(admin_case.stood_there), false)`
/**
 * Nothing but an answer to this keeps closed what stood there with it, nor to the `but` cases. When in doubt this says no:
 * anything else about it that waits, had a no or an order, two people who wait for an answer about the other of the two,
 * or a file that is closed because of something else.
 */
const isAllThatCloses = (but: string) => `(part is not null and not is_ordered
  and exists (select 1 from safety_check looked where looked.thing_id = admin_case.thing_id
     and (${isOneOf('admin_case.content', 'looked.content')} or ${isOneOf('admin_case.content', 'looked.shown_content')}))
  and not exists (select 1 from admin_case other where other.thing_id = admin_case.thing_id and other.id <> admin_case.id and not ${but} and not other.closes_nothing
     and (other.why = 'order' or other.is_ordered or ${isOpenChildCase('other')} or other.no_to_names && array_remove(admin_case.stood_there, admin_case.content)
       or (other.content = any(admin_case.stood_there) and (other.decision = 'waiting' or other.stands = 'closed'))))
  and not exists (select 1 from safety_check looked join report on report.check_id = looked.id
     where looked.thing_id = admin_case.thing_id and report.content = any(admin_case.stood_there) and report.content <> admin_case.content
       and not report.answered and not report.before_yes
       and not exists (select 1 from admin_case other where other.thing_id = looked.thing_id and other.content = report.content and ${but})
     group by report.content having count(*) > 1)
  and not exists (select 1 from person join media on media.id in (person.picture_id, person.wanted_picture_id)
     join closed_file said on said.print = media.print or said.path = media.path
     where person.id = admin_case.thing_id and said.because_of <> admin_case.thing_id and said.state <> 'fine'))`
const YES_OPENS_ALL = `(decision = 'waiting' and ${isAllThatCloses('false')})`
/** Nobody sees either of the two until both have an answer. */
const NEEDS_BOTH = `(decision <> 'closed' and ${isAllThatCloses(IS_THE_OTHER)}
  and not exists (select 1 from safety_check looked where looked.thing_id = admin_case.thing_id and looked.shown_content is not null)
  and exists (select 1 from admin_case other where other.thing_id = admin_case.thing_id and ${IS_THE_OTHER}))`

/** Everything an admin reads in a list, as SQL. Expects their id as $1. */
export const SHOWN = `admin_case.id, admin_case.kind, why, ${ABOUT} as about, reasons, ${isoTime('opened_at')} as "openedAt", decision, version,
  (${IS_SHARED} and ${IS_SEEN}) as "othersCanSee",
  (select case when under_post is not null then 'post' when under_memory is not null then 'memory' end
     from post where id = admin_case.thing_id) as "replyTo",
  exists (select 1 from post where id = admin_case.thing_id and under_letter is not null) as "isReplyToLetter",
  case when name_beside is not null then 'picture_and_name' else part end as part,
  ${YES_OPENS_ALL} as "yesOpensAll", ${NEEDS_BOTH} as "needsBoth",
  (decision = 'open' and ${IS_CLOSED}) as "stillClosed",
  ${HELD_BEFORE} as "heldBefore", not ${IS_INVOLVED} as "mayDecide", ${IN_THEIR_CIRCLE} as "inYourCircle",
  coalesce((select json_agg(json_build_object('of', of, 'state', state) order by of)
              from admin_closure where case_id = admin_case.id), '[]') as closures`

/** As SQL: nobody has decided, and it is still closed as it was, or what was said of it at once still stands. A child case waits whatever became of the thing, and nothing else that others read again. */
export const WAITS = `(not ${isTheirs('$1')} and ${IS_HERE} and not ${isOvertaken} and decision = 'waiting' and (why = 'child' or (${IS_CLOSED} and (why = 'order' or ${IS_SHARED})) or (${IS_SAID_OF_OPEN} and ${IS_SHARED})))`

/** As SQL: something waits that this admin may decide. */
export const HAS_CASE = `exists (select 1 from admin_case where ${WAITS} and not ${IS_INVOLVED})`

/** As SQL: an admin may still read it. What an account or a circle was closed for stays, so that it can be opened again. */
export const MAY_SEE = `(not ${isTheirs('$1')} and (${IS_HERE} or exists (select 1 from admin_closure where case_id = admin_case.id)))`

export async function findCase(db: DatabasePort, admin: PersonId, caseId: string): Promise<Case | null> {
  const [found] = await db.query<Case>(
    `select id, json_build_object('kind', kind, 'id', thing_id) as what, content, whole, author_id as "authorId", circle_ids as "circleIds", why, ${ABOUT} as about, version,
            child_case_id as "childCaseId", part, ${IS_INVOLVED} as "isInvolved", ${IN_THEIR_CIRCLE} as "inTheirCircle",
            ${IS_HERE} as "isHere", ${IS_OPEN_AGAIN} as "isOpenAgain", ${isOvertaken} as "isOvertaken"
       from admin_case where id = $2 and not ${isTheirs('$1')}`,
    [admin, caseId],
  )
  return found ?? null
}

/** Until the transaction ends, no other admin decides about it. */
export async function holdCase(tx: DatabasePort, admin: PersonId, caseId: string): Promise<Case | NoCase> {
  await tx.query('select 1 from admin_case where id = $1 for update', [caseId])
  const found = await findCase(tx, admin, caseId)
  if (!found) return 'not_found'
  return found.isInvolved ? 'not_yours_to_decide' : found
}
