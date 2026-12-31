import type { AdminCase, CircleId, Input, PersonId } from '@anvaya/shared'
import { isOpenIn } from '../../access/seeing-posts'
import { tellNew, whileWatched } from '../../access/sight'
import { isDownIn, isTurnDown } from '../../access/taken-down'
import { isOneOf } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import { microseconds } from '../page'
import type { Place } from '../page'
import { contentOf, holdCheck, ownWords, readThing } from '../safety'
import type { CheckHeld } from '../safety'
import { endIfChanged } from '../taken-down/ended'
import { forgetHidden, holdAll, holdCirclesOf, takeAway, unlessMoved } from '../taken-down/there'
import type { What } from '../taken-down/there'
import { isoTime } from '../time'
import type { Trash } from '../trash'
import { childrenOf, parentsOf } from './case'
import type { NoCase } from './case'
import { writeDown } from './records'

interface Needs {
  db: DatabasePort
  linkSecret: string
  trash: Pick<Trash, 'add'>
  now: () => Date
}

interface Asked {
  id: string
  what: What
  circleId: CircleId
  author: PersonId
  by: PersonId | null
  content: string
  version: number
  isInvolved: boolean
  inTheirCircle: boolean
}

const AT = microseconds('admins_asked_at')
/**
 * Whoever took it down, a parent of a child it was made for, and whoever reported it. For a parent's also whoever looks
 * after a child with them, or ever did.
 */
const IS_INVOLVED = `($1 = any(guardian_ids) or $1 in (${parentsOf(childrenOf('taken_down.thing_id'))}) or $1 in (
    select other.person_id from was_parent mine join was_parent other on other.child_mark = mine.child_mark
     where is_for_child and mine.person_id = taken_down.by_id)
  or exists (select 1 from safety_check looked where looked.thing_id = taken_down.thing_id and $1 = any(looked.reporters)))`
const IN_THEIR_CIRCLE = `exists (
  select 1 from circle_member where person_id = $1 and circle_id = taken_down.circle_id)`
/**
 * Never for its author, nor while it says anything else than what was taken down, nor while anything else is open about it: a case about a child
 * or an order comes first. Once whoever took it down has said yes, there is nothing to ask.
 */
const IS_HERE = `(admins_said in ('waiting', 'open', 'closed') and author_id <> $1 and lifted_by is distinct from 'whoever_did' and exists (
  select 1 from safety_check looked where looked.thing_id = taken_down.thing_id
     and ${isOneOf('taken_down.content', 'looked.content')} and looked.status = 'fine'))`
const isIn = (kind: 'post' | 'memory') => `exists (select 1 from ${kind}_circle at
  where at.${kind}_id = taken_down.thing_id and ${isOpenIn('at')} and not ${isDownIn('at', kind)})`
/** In another circle, or here again after a yes. */
const IS_SEEN = `(${isIn('post')} or ${isIn('memory')} or exists (select 1 from turn join thread on thread.id = turn.thread_id
  where turn.id = taken_down.thing_id and not ${isTurnDown('turn')}))`
const SHOWN = `taken_down.id, taken_down.kind, 'taken_down' as why, null as about, '[]'::json as reasons,
  ${isoTime('admins_asked_at')} as "openedAt", admins_said as decision, version, ${IS_SEEN} as "othersCanSee", null as part, false as "yesOpensAll", false as "needsBoth", false as "stillClosed", 0 as "heldBefore",
  not ${IS_INVOLVED} as "mayDecide", ${IN_THEIR_CIRCLE} as "inYourCircle", '[]'::json as closures`

/** As SQL: somebody asks for something back, and this admin may decide it. */
export const HAS_ASKED = `exists (
  select 1 from taken_down where ${IS_HERE} and admins_said = 'waiting' and not ${IS_INVOLVED})`

export async function seeAsked(db: DatabasePort, admin: PersonId, id: string): Promise<AdminCase | null> {
  const [found] = await db.query<AdminCase>(`select ${SHOWN} from taken_down where id = $2 and ${IS_HERE}`, [admin, id])
  return found ?? null
}

/** In the same order as the cases, so that both can go into one list. */
export const askedWaiting = (db: DatabasePort, admin: PersonId, from: Place | null, limit: number) =>
  db.query<AdminCase & Place>(
    `select ${SHOWN}, ${AT}::text as at from taken_down
      where ${IS_HERE} and admins_said = 'waiting' and ($2::bigint is null or (${AT}, id) < ($2::bigint, $3::uuid))
      order by ${AT} desc, id desc limit $4`,
    [admin, from?.at ?? null, from?.id ?? null, limit],
  )

export async function findAsked(db: DatabasePort, admin: PersonId, id: string): Promise<Asked | null> {
  const [found] = await db.query<Asked>(
    `select id, json_build_object('kind', kind, 'id', thing_id) as what, circle_id as "circleId", author_id as author,
            by_id as by, content, version, ${IS_INVOLVED} as "isInvolved",
            ${IN_THEIR_CIRCLE} as "inTheirCircle"
       from taken_down where id = $2 and ${IS_HERE}`,
    [admin, id],
  )
  return found ?? null
}

/** Only that one thing, as it was asked about. Written down before they get it. */
export async function readAsked(db: DatabasePort, linkSecret: string, admin: PersonId, asked: Asked) {
  const thing = await readThing(db, asked.what)
  if (!thing || (await contentOf(linkSecret, thing)) !== asked.content) return null
  await writeDown(db, admin, 'looked', asked)
  return { words: ownWords(thing).join('\n\n') || null, files: thing.files.filter(({ status }) => status === 'ready') }
}

/**
 * After a yes its author may share it there again. A no holds until whoever took it down says yes. Both
 * can be said again the other way round, by whoever has read the first answer. Of two at the same moment, the first counts.
 */
export function decideAsked(
  { db, linkSecret, trash, now }: Needs,
  admin: PersonId,
  { caseId, decision, version, reason }: Input<'decideCase'>,
): Promise<'decided' | 'look_again' | NoCase> {
  return unlessMoved(db, async (tx) => {
    const found = await findAsked(tx, admin, caseId)
    if (!found) return 'not_found'
    const { circleId, what } = found
    const others = await holdCirclesOf(tx, circleId, what)
    await holdAll(tx, [what, ...others])
    const asItIs = await holdCheck(tx, linkSecret, what)
    await tx.query('select 1 from taken_down where id = $1 for update', [caseId])
    const held = await findAsked(tx, admin, caseId)
    if (!held) return 'not_found'
    if (held.isInvolved) return 'not_yours_to_decide'
    if (held.version !== version) return 'look_again'
    if ((await endIfChanged(tx, linkSecret, what)) || !(await isAsItWas(linkSecret, asItIs, held))) return 'look_again'
    if (decision === 'open') await letBack(tx, trash, caseId, now())
    else await takeAway(tx, circleId, [what, ...others], () => keepDown(tx, caseId))
    await writeDown(tx, admin, decision === 'open' ? 'let_through' : 'kept_closed', held, { reason: reason ?? null })
    await tellNew(
      tx,
      [held.author, held.by].filter((one) => one !== null),
    )
    return 'decided'
  })
}

/** Their answer is only for what they could see. */
const isAsItWas = async (linkSecret: string, now: CheckHeld | null, { content }: Asked) =>
  now !== null && (await contentOf(linkSecret, now.thing)) === content

async function letBack(tx: DatabasePort, trash: Needs['trash'], id: string, now: Date): Promise<void> {
  await forgetHidden(tx, trash, id, now)
  await whileWatched(tx, [{ kind: 'taken_down', id }], () =>
    tx.query(
      `update taken_down set admins_said = 'open', lifted_at = coalesce(lifted_at, now()), lifted_by = 'admins', version = version + 1 where id = $1`,
      [id],
    ),
  )
}

const keepDown = (tx: DatabasePort, id: string) =>
  tx.query(
    `update taken_down set admins_said = 'closed', lifted_at = null, lifted_by = null, version = version + 1 where id = $1`,
    [id],
  )
