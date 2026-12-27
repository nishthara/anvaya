import type { ChildId, CircleId, PersonId } from '@anvaya/shared'
import { holdBeside, holdChildren } from '../../access/in-line'
import { isAllowedIn, isKnownIn, whoKnows } from '../../access/children-here'
import type { Named } from '../../access/children-here'
import { tellNew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'

/** Then an admin looks, whether somebody said no or nobody answered. So how soon one looks tells a parent nothing. */
const DAYS = 7
/** So that no minute takes long. */
const MOST_AT_ONCE = 50

export interface Place {
  childId: ChildId
  circleId: CircleId
}

/**
 * As SQL: one of this child's parents is or was a parent of the one with that mark. Only who is a parent of this one now
 * counts, or somebody who has stepped back could have the child held up by a no about a profile of their own.
 */
const isAkin = (
  child: Named,
  mark: Named,
) => `exists (select 1 from guardian mine join was_parent theirs using (person_id)
  where mine.child_id = ${child} and mine.agreed_at is not null and theirs.child_mark = ${mark})`

/**
 * As SQL: somebody, or an admin, said no there about a parent of this child, for another child, and no admin has let that
 * one through. It counts against those the no was about and nobody else, whoever else looked after that child with them.
 */
const AGAINST_AKIN = (child: Named, circle: Named) => `from child_doubt other
  where other.circle_id = ${circle} and other.child_mark <> mark_of(${child})
    and (other.decision = 'closed' or (other.said_no <> '{}' and other.decision <> 'open'))
    and exists (select 1 from guardian mine
                 where mine.child_id = ${child} and mine.agreed_at is not null and mine.person_id = any(other.about))`

/**
 * As SQL: two parents alone aren't enough for this child in this circle. Somebody there was asked about the child or another
 * one of theirs, and others don't see that one yet, or there was a no about another one.
 */
export const isWaitingIn = (child: Named, circle: Named) => `(exists (select 1 ${AGAINST_AKIN(child, circle)})
  or exists (select 1 from child_asked
  where child_asked.circle_id = ${circle} and not is_settled
    and (child_asked.child_mark = mark_of(${child}) or ${isAkin(child, 'child_asked.child_mark')})))`

/** Once a child was seen there before anybody was asked, there is nothing to wait for. */
export async function noteAsked(tx: DatabasePort, { childId, circleId }: Place): Promise<void> {
  await tx.query(
    `insert into child_asked (circle_id, child_mark, child_id, is_settled) values ($2, mark_of($1), $1, ${isKnownIn('$1', '$2')})
     on conflict do nothing`,
    [childId, circleId],
  )
}

/** Whether others see the child there now. */
export async function settle(tx: DatabasePort, { childId, circleId }: Place): Promise<boolean> {
  const [now] = await tx.query<{ isKnown: boolean }>(
    `update child_asked set is_settled = ${isKnownIn('$1', '$2')}
      where child_mark = mark_of($1) and circle_id = $2 returning is_settled as "isKnown"`,
    [childId, circleId],
  )
  return now?.isKnown ?? false
}

/** A yes. After a no it changes nothing, also after one about another child of theirs. Who is seen already stays so. */
export async function isKnownNow(tx: DatabasePort, place: Place): Promise<void> {
  const here = [place.childId, place.circleId]
  const wasSeen = (await tx.query(`select 1 where ${isKnownIn('$1::uuid', '$2::uuid')}`, here)).length > 0
  const known = await tx.query(
    `insert into child_known (child_id, circle_id, how) values ($1, $2, 'member')
     on conflict (child_id, circle_id) do update set how = 'member' where child_known.how in ('before', 'parent') returning 1`,
    here,
  )
  // Nobody said no, and an admin only looks because nobody had answered.
  await tx.query(
    `delete from child_doubt where child_id = $1 and circle_id = $2 and hides and decision = 'waiting' and said_no = '{}'`,
    here,
  )
  if (!wasSeen && (await isAgainstAkin(tx, place))) await waitForAdmin(tx, place)
  if ((await settle(tx, place)) && known.length > 0)
    await tellNew(tx, await whoKnows(tx, [place.childId], place.circleId))
}

const isAgainstAkin = async (tx: DatabasePort, { childId, circleId }: Place) =>
  (await tx.query(`select 1 ${AGAINST_AKIN('$1', '$2')} limit 1`, [childId, circleId])).length > 0

/**
 * With what was said about another child of theirs, so that no admin lets this one through without knowing it. Then it is
 * about whoever that was about, and otherwise about every parent.
 */
async function waitForAdmin(tx: DatabasePort, { childId, circleId }: Place): Promise<void> {
  await tx.query(
    `with akin as (select about, said_no ${AGAINST_AKIN('$1', '$2')})
     insert into child_doubt (child_id, circle_id, child_mark, about, said_no, hides, is_told)
     values ($1, $2, mark_of($1),
             case when exists (select 1 from akin) then array(select distinct unnest(about) from akin)
                  else array(select person_id from guardian where child_id = $1 and agreed_at is not null) end,
             array(select distinct unnest(said_no) from akin), true, false)
     on conflict (child_id, circle_id) do nothing`,
    [childId, circleId],
  )
}

/**
 * One doubt for each child and circle. What an admin has closed stays closed, and what they let through waits once more.
 * After silence it was about every parent, and with the first no it is about whoever that no is about. What an admin has
 * closed stays about all of them.
 */
export async function saidNo(
  tx: DatabasePort,
  { childId, circleId }: Place,
  { about, by }: { about: PersonId; by: PersonId },
): Promise<{ id: string; isTold: boolean }> {
  const [doubt] = await tx.query<{ id: string; isTold: boolean }>(
    `insert into child_doubt (child_id, circle_id, child_mark, about, said_no, hides, is_told)
     select $1, $2, mark_of($1), array[$3::uuid], array[$4::uuid], not is_there, is_there
       from (select exists (select 1 from child_known where child_id = $1 and circle_id = $2) as is_there) known
     on conflict (child_id, circle_id) do update
       set about = case when child_doubt.said_no = '{}' and child_doubt.decision <> 'closed' then excluded.about
                        else array(select distinct unnest(child_doubt.about || excluded.about)) end,
           said_no = child_doubt.said_no || excluded.said_no, version = child_doubt.version + 1,
           opened_at = case when child_doubt.decision = 'open' then clock_timestamp() else child_doubt.opened_at end,
           decision = case when child_doubt.decision = 'open' then 'waiting' else child_doubt.decision end
     returning id, is_told as "isTold"`,
    [childId, circleId, about, by],
  )
  if (!doubt) throw new Error('An insert returned no doubt')
  return doubt
}

export interface WaitingNeeds {
  db: DatabasePort
  now: () => Date
  /** In the same transaction, so no doubt is ever forgotten. */
  tellDoubt: (tx: DatabasePort, doubtId: string) => Promise<void>
}

/** Since when at least. `$1` is now. */
const UNTIL = `$1::timestamptz - interval '${String(DAYS)} days'`
/** As SQL: nobody has said yes for so long, and nobody waits for an admin yet. */
const SILENT = `from child_asked
  where not is_settled and asked_at <= ${UNTIL} and ${isAllowedIn('child_asked.child_id', 'child_asked.circle_id')} and not exists (
    select 1 from child_doubt where child_doubt.child_id = child_asked.child_id and child_doubt.circle_id = child_asked.circle_id)`
/** As SQL: an admin has to hear of it now. */
const DUE = `from child_doubt waits where not is_told
  and (waits.child_id is null or ${isAllowedIn('waits.child_id', 'waits.circle_id')})
  and exists (select 1 from circle where circle.id = waits.circle_id and closed_at is null) and not exists (
    select 1 from child_asked asked
     where asked.circle_id = waits.circle_id and asked.child_mark = waits.child_mark and asked.asked_at > ${UNTIL})`
/** As SQL: the profile is gone, and nobody had said anything. */
const FOR_NOTHING = `from child_doubt where child_id is null and said_no = '{}' and decision = 'waiting'`

/** For the minute's one look, so that no other question is asked while there is nothing to do. `$1` is now. */
export const A_CHILD_WAITS = `(
  exists (select 1 ${SILENT}) or exists (select 1 ${DUE}) or exists (select 1 ${FOR_NOTHING}))`

/** Two at once are fine. In a circle that is deleted, and may still come back, all of it waits. */
export async function askAdmins({ db, now, tellDoubt }: WaitingNeeds): Promise<void> {
  const at = now().toISOString()
  const silent = await db.query<Place>(
    `select child_id as "childId", circle_id as "circleId" ${SILENT} order by asked_at limit ${String(MOST_AT_ONCE)}`,
    [at],
  )
  for (const place of silent) {
    await db.transaction(async (tx) => {
      // As everybody holds them who changes where a child may be. A yes may have come meanwhile.
      await holdBeside(tx, [place.circleId], 'share')
      const child = await holdChildren(tx, 'id = $1', [place.childId])
      if (child.length > 0 && !(await settle(tx, place))) await waitForAdmin(tx, place)
    })
  }
  await db.transaction(async (tx) => {
    const due = await tx.query<{ id: string }>(
      `update child_doubt set is_told = true, opened_at = clock_timestamp() where id in (
         select id ${DUE} order by id limit ${String(MOST_AT_ONCE)} for update skip locked) returning id`,
      [at],
    )
    for (const { id } of due) await tellDoubt(tx, id)
  })
  await db.query(`delete ${FOR_NOTHING}`)
}
