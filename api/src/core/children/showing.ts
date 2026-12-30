import type { ChildId, CircleId, NewcomerId, PersonId } from '@anvaya/shared'
import { holdChildren } from '../../access/in-line'
import { hasHiddenChild, isAllowedIn, isHiddenFrom, isNotShownTo, isParent } from '../../access/children-here'
import { startAnew, tellNew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'

/** One parent's yes to showing their child in one circle. The child must be held. */
interface Shown {
  childId: ChildId
  circleId: CircleId
  parent: PersonId
}

export async function hasSaidYes(tx: DatabasePort, { childId, circleId, parent }: Shown): Promise<boolean> {
  const said = await tx.query(
    'select 1 from child_circle where child_id = $1 and circle_id = $2 and person_id = $3 and has_answered',
    [childId, circleId, parent],
  )
  return said.length > 0
}

/** A yes to a circle is one to everybody there. Whoever has left keeps the letter in their hand. */
export async function showToAll(tx: DatabasePort, { childId, circleId, parent }: Shown): Promise<void> {
  await tx.query(
    `insert into child_shown (child_id, circle_id, parent_id, person_id, coming_id, is_yes)
     select $1, circle_id, $3, person_id, coming_id, true from circle_member where circle_id = $2
     on conflict (child_id, circle_id, parent_id, person_id) do update set coming_id = excluded.coming_id, is_yes = true`,
    [childId, circleId, parent],
  )
}

/** One parent's answer about one person, for the time that they came as this. Nothing if they came back at this very moment. */
export async function answerFor(
  tx: DatabasePort,
  {
    childId,
    circleId,
    parent,
    person,
    coming,
    isYes,
  }: Shown & { person: PersonId; coming: NewcomerId; isYes: boolean },
): Promise<void> {
  await tx.query(
    `insert into child_shown (child_id, circle_id, parent_id, person_id, coming_id, is_yes)
     select $1, circle_id, $3, person_id, coming_id, $5 from circle_member
      where circle_id = $2 and person_id = $4 and coming_id = $6
     on conflict (child_id, circle_id, parent_id, person_id) do update
       set coming_id = excluded.coming_id, is_yes = excluded.is_yes`,
    [childId, circleId, parent, person, isYes, coming],
  )
  if (isYes) await answerForWhoIsAway(tx, [childId], { circleId, person, coming })
}

/** A parent who isn't in that circle can't say who somebody there is. So the other decides for both. */
async function answerForWhoIsAway(
  tx: DatabasePort,
  childIds: ChildId[],
  { circleId, person, coming }: { circleId: CircleId; person: PersonId; coming: NewcomerId },
): Promise<void> {
  await tx.query(
    `insert into child_shown (child_id, circle_id, parent_id, person_id, coming_id, is_yes)
     select said.child_id, said.circle_id, said.person_id, place.person_id, place.coming_id, true
       from child_circle said join circle_member place on place.circle_id = said.circle_id and place.person_id = $3
        and place.coming_id = $4
      where said.child_id = any($1::uuid[]) and said.circle_id = $2 and said.has_answered and not exists (
        select 1 from circle_member here
         where here.circle_id = said.circle_id and here.person_id = said.person_id and here.removed_at is null)
     on conflict (child_id, circle_id, parent_id, person_id) do update set coming_id = excluded.coming_id, is_yes = true`,
    [childIds, circleId, person, coming],
  )
}

/**
 * Whoever joined as somebody who was here before could be anybody. "Yes, that's them" from a parent brings back the yes
 * that this parent gave when that place was still without an account, and never a new one. "Not them" takes it back, and
 * then only their yes to showing the child opens it.
 */
export async function hearsWhoItIs(
  tx: DatabasePort,
  { circleId, personId, parent, isThem }: { circleId: CircleId; personId: PersonId; parent: PersonId; isThem: boolean },
): Promise<void> {
  const which = 'shown.circle_id = $1 and shown.person_id = $2 and shown.parent_id = $3 and shown.is_yes'
  const shown = await holdChildren(tx, `id in (select child_id from child_shown shown where ${which})`, [
    circleId,
    personId,
    parent,
  ])
  if (shown.length === 0) return
  const saw = await childrenSeenBy(tx, circleId, personId)
  const changed = await tx.query<{ id: ChildId; coming: NewcomerId }>(
    `update child_shown shown set coming_id = place.coming_id, is_yes = $4
       from circle_member place
      where ${which} and place.circle_id = $1 and place.person_id = $2
        and (not $4 or shown.coming_id = place.coming_before) returning shown.child_id as id, shown.coming_id as coming`,
    [circleId, personId, parent, isThem],
  )
  const ids = changed.map(({ id }) => id)
  const [one] = changed
  if (isThem && one) await answerForWhoIsAway(tx, ids, { circleId, person: personId, coming: one.coming })
  const sees = await childrenSeenBy(tx, circleId, personId)
  if (saw.some((id) => !sees.includes(id))) await startAnew(tx, [personId])
  else if (sees.length > saw.length) await tellNew(tx, [personId])
}

async function childrenSeenBy(tx: DatabasePort, circleId: CircleId, person: PersonId): Promise<ChildId[]> {
  const seen = await tx.query<{ id: ChildId }>(
    `select distinct child_id as id from child_circle
      where circle_id = $1 and not ${isHiddenFrom('child_circle.child_id', '$1', '$2')}`,
    [circleId, person],
  )
  return seen.map(({ id }) => id)
}

/** Somebody who was here without a login turns out to have an account. A yes to their place waits to hear that it is them. */
export async function handOverShown(
  tx: DatabasePort,
  circleId: CircleId,
  { before, now }: { before: PersonId; now: PersonId },
): Promise<void> {
  await tx.query(
    `update circle_member place set coming_before = was.coming_id from circle_member was
      where place.circle_id = $1 and place.person_id = $3 and was.circle_id = $1 and was.person_id = $2`,
    [circleId, before, now],
  )
  await tx.query('delete from child_shown where circle_id = $1 and person_id = $2', [circleId, now])
  await tx.query('update child_shown set person_id = $3 where circle_id = $1 and person_id = $2', [
    circleId,
    before,
    now,
  ])
}

/**
 * As SQL over `thing` and `place`. Where the child is no longer allowed, everybody would count as not shown, though they
 * have long read what is there. While a second parent has yet to answer, only the yes of the first says who is new.
 */
const WAS_NOT_SHOWN = `(${isAllowedIn('thing.child_id', 'place.circle_id')}
    and ${isNotShownTo('thing.child_id', 'place.circle_id', 'place.person_id')}
  or not ${isParent('thing.child_id', 'place.person_id')} and exists (
    select 1 from child_circle yes
     where yes.child_id = thing.child_id and yes.circle_id = place.circle_id and yes.has_answered and not exists (
       select 1 from child_shown shown
        where shown.child_id = yes.child_id and shown.circle_id = yes.circle_id and shown.parent_id = yes.person_id
          and shown.person_id = place.person_id and shown.coming_id = place.coming_id and shown.is_yes)))`

const WHERE_IT_IS = {
  post: {
    // Also in a memory, or that would say that there is more once the child isn't there any more.
    from: `post thing join (select post_id, circle_id from post_circle union
      select memory_thing.post_id, memory_circle.circle_id from memory_thing join memory_circle using (memory_id)) at on at.post_id = thing.id`,
    circle: 'at.circle_id',
    by: 'thing.author_id',
  },
  letter: {
    from: '(select * from letter where not is_nameless) thing',
    circle: 'thing.circle_id',
    by: 'thing.from_id',
  },
  thread: {
    from: `thread at join (select thread_id as id, author_id, child_id from turn where not is_kept_back) thing on thing.id = at.id`,
    circle: 'at.circle_id',
    by: 'thing.author_id',
  },
} as const

/**
 * Comes before anything stops being for these children: a no to a circle, a parent who steps back, or a profile that goes.
 * None of that may open it for whoever was still new to the child.
 */
export async function keepFromWhoIsNew(
  tx: DatabasePort,
  childIds: ChildId[],
  only: { circleId?: CircleId; by?: PersonId } = {},
): Promise<void> {
  for (const [kind, { from, circle, by }] of Object.entries(WHERE_IT_IS)) {
    await tx.query(
      `insert into kept_from (${kind}_id, coming_id)
       select distinct thing.id, place.coming_id from ${from} join circle_member place on place.circle_id = ${circle}
        where thing.child_id = any($1::uuid[]) and ($2::uuid is null or ${circle} = $2) and ($3::uuid is null or ${by} = $3)
          and ${WAS_NOT_SHOWN}
       on conflict do nothing`,
      [childIds, only.circleId ?? null, only.by ?? null],
    )
  }
}

/** Before a profile goes: what was said beside something for the child stays hidden from whoever can't see the child now. */
export async function keepRepliesFrom(tx: DatabasePort, childIds: ChildId[]): Promise<void> {
  await tx.query(
    `insert into kept_from (post_id, coming_id)
     select post.id, place.coming_id from post join circle_member place on place.circle_id = post.reply_in
      where post.was_for && array(select mark_of(id) from unnest($1::uuid[]) as going (id))
        and ${hasHiddenChild('post.was_for', 'place.person_id')}
     on conflict do nothing`,
    [childIds],
  )
}
