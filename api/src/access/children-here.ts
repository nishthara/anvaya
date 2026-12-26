import type { ChildId, CircleId, PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'
import type { Viewer } from './viewer'

/**
 * A name in SQL with its table, or a value. The rules here have tables of their own, and a bare `child_id` would mean the
 * one of the nearest table: a rule about one child would then be asked of every child there is.
 */
export type Named = `${string}.${string}` | `$${string}` | 'null'

/** Whether somebody looks after a child, as SQL. The one definition. Whoever was only asked doesn't. */
export const isParent = (child: Named, person: Named) => `exists (
  select 1 from guardian mine where mine.child_id = ${child} and mine.person_id = ${person} and mine.agreed_at is not null)`

/**
 * Whether a child is allowed in a circle, as SQL. The one definition: every parent has said yes to it. One who was only
 * asked doesn't count yet.
 */
export const isAllowedIn = (child: Named, circle: Named) => `(
  exists (select 1 from guardian allowed where allowed.child_id = ${child} and allowed.agreed_at is not null)
  and not exists (
    select 1 from guardian missing
     where missing.child_id = ${child} and missing.agreed_at is not null and not exists (
       select 1 from child_circle yes
        where yes.child_id = missing.child_id and yes.person_id = missing.person_id and yes.circle_id = ${circle}
          and yes.has_answered)))`

/**
 * As SQL: somebody became a parent of this child while an admin had closed the circle, and hasn't answered for it yet.
 * What was made for the child there is hidden from all but its author, and is there again with their yes.
 */
export const isUnanswered = (child: Named, circle: Named) => `exists (
  select 1 from child_circle unsaid
   where unsaid.child_id = ${child} and unsaid.circle_id = ${circle} and not unsaid.has_answered)`

/**
 * As SQL: somebody else there has said whose child it is, or the child was there before anybody was asked, or an admin is
 * sure. Not while somebody said no before any of that, or an admin did.
 */
export const isKnownIn = (child: Named, circle: Named) => `(exists (
  select 1 from child_known said where said.child_id = ${child} and said.circle_id = ${circle})
  and not exists (
    select 1 from child_doubt doubt where doubt.child_id = ${child} and doubt.circle_id = ${circle} and doubt.hides))`

/**
 * As SQL: nobody else there has said yet whose child it is. Then nobody with an account sees the child there but the
 * parents. Whoever has no account sees nothing but the one question behind their link, and that stays open.
 * In the lists it stands dozens of times, and Postgres plans each `exists` twice and nested ones more often, so it is one
 * lookup that says the same as `isKnownIn` and `isParent`. There is at most one row of each.
 */
export const isUnconfirmed = (child: Named, circle: Named, viewer: Named) => `coalesce((
  select reader.login_id is not null and parent.agreed_at is null and (said.child_id is null or doubt.hides is true)
    from person reader
    left join guardian parent on parent.child_id = ${child} and parent.person_id = reader.id
    left join child_known said on said.child_id = ${child} and said.circle_id = ${circle}
    left join child_doubt doubt on doubt.child_id = ${child} and doubt.circle_id = ${circle}
   where reader.id = ${viewer} and ${child} is not null), false)`

/**
 * As SQL: somebody came into this circle, or came back, and not every parent has said yes to showing them the child.
 * Parents themselves are never new. A parent who hasn't answered for the circle makes nobody new: that is `isUnanswered`,
 * and whoever was there keeps the letters in their hand meanwhile. One lookup, for the reason that `isUnconfirmed` gives.
 * Nor is whoever was never there, who sees nothing of the circle anyway.
 */
export const isNewTo = (child: Named, circle: Named, viewer: Named) => `coalesce((
  select true from circle_member newcomer join guardian shows on shows.child_id = ${child} and shows.agreed_at is not null
   where newcomer.circle_id = ${circle} and newcomer.person_id = ${viewer} and not ${isParent(child, viewer)} and not exists (
     select 1 from child_shown shown
      where shown.child_id = shows.child_id and shown.circle_id = newcomer.circle_id and shown.parent_id = shows.person_id
        and shown.person_id = newcomer.person_id and shown.coming_id = newcomer.coming_id and shown.is_yes)
     and not exists (
     select 1 from child_circle unsaid
      where unsaid.child_id = shows.child_id and unsaid.person_id = shows.person_id
        and unsaid.circle_id = newcomer.circle_id and not unsaid.has_answered)
   limit 1), false)`

/** As SQL: a reason that lies with this viewer, or with the child. Whatever else hides a child from somebody is added here. */
export const isNotShownTo = (child: Named, circle: Named, viewer: Named) =>
  `(${isNewTo(child, circle, viewer)} or ${isUnconfirmed(child, circle, viewer)})`

/**
 * As SQL: what is for this child in this circle is hidden from this viewer. The one definition. Every rule about seeing
 * something asks it, and nobody who can't see it may learn that there is anything. It says nothing about whoever made it.
 */
export const isHiddenFrom = (child: Named, circle: Named, viewer: Named) =>
  `(${isUnanswered(child, circle)} or ${isNotShownTo(child, circle, viewer)})`

/**
 * As SQL: this was hidden from this viewer as something for a child when it stopped being that. They came to this circle
 * once since then at most, so whoever leaves and comes back finds what anybody finds who comes after that.
 */
export const wasKeptFrom = (kind: 'post' | 'letter' | 'thread', id: Named, circle: Named, viewer: Named) => `exists (
  select 1 from kept_from join circle_member kept on kept.coming_id = kept_from.coming_id
   where kept_from.${kind}_id = ${id} and kept.circle_id = ${circle} and kept.person_id = ${viewer})`

/** Its author shares a post there anew, and that is for everybody who may see it now. */
export async function keepFromNobody(tx: DatabasePort, postId: string, circleIds: CircleId[]): Promise<void> {
  await tx.query(
    `delete from kept_from using circle_member kept
      where kept.coming_id = kept_from.coming_id and kept_from.post_id = $1 and kept.circle_id = any($2::uuid[])`,
    [postId, circleIds],
  )
}

/** Everybody in the circle now who can see that one of these children is there. Only they may hear of a change. */
export async function whoKnows(db: DatabasePort, childIds: ChildId[], circleId: CircleId): Promise<PersonId[]> {
  const people = await db.query<{ id: PersonId }>(
    `select member.person_id as id from circle_member member
      where member.circle_id = $2 and member.removed_at is null and exists (
        select 1 from unnest($1::uuid[]) as known (id) where not ${isHiddenFrom('known.id', 'member.circle_id', 'member.person_id')})`,
    [childIds, circleId],
  )
  return people.map(({ id }) => id)
}

/** Whether a parent of the child is in the circle now, as SQL. Without one, the child isn't there either. */
export const hasParentIn = (child: Named, circle: Named) => `exists (
  select 1 from guardian here join circle_member place on place.person_id = here.person_id
   where here.child_id = ${child} and here.agreed_at is not null
     and place.circle_id = ${circle} and place.removed_at is null)`

/** Whether they are in it, or come back to it once it opens again, as SQL over `place`. Nothing may end meanwhile. */
export const KEEPS_PLACE = `(place.removed_at is null
  or exists (select 1 from circle where circle.id = place.circle_id and place.removed_at in (shut_at, closed_at)))`

/**
 * As SQL over `guardian`, for somebody who was asked: whether they hear of it. Not from somebody they blocked, nor once
 * the two are in no circle together, nor from whoever is no parent any more.
 */
export const IS_HEARD = `guardian.agreed_at is null
  and not exists (select 1 from block where block.by_id = guardian.person_id and block.person_id = guardian.asked_by)
  and exists (select 1 from guardian asker
               where asker.child_id = guardian.child_id and asker.person_id = guardian.asked_by and asker.agreed_at is not null)
  and exists (select 1 from circle_member mine join circle_member theirs on theirs.circle_id = mine.circle_id
               where mine.person_id = guardian.person_id and theirs.person_id = guardian.asked_by
                 and mine.removed_at is null and theirs.removed_at is null)`

/**
 * Whether somebody reads a child's nickname on a question they can hear, as SQL over `turn`. The two who talk always did.
 * The others do where the child is allowed and shown to them.
 */
export const mayReadNameOnTurn = (viewer: Viewer | 'null') => `(select ${viewer}::uuid is null
    or ${viewer} in (asked.asked_by, asked.teller_id) or (${isAllowedIn('turn.child_id', 'asked.circle_id')} and not ${isHiddenFrom('turn.child_id', 'asked.circle_id', viewer)})
  from thread asked where asked.id = turn.thread_id)`

export async function isParentOf(db: DatabasePort, person: PersonId, childId: ChildId): Promise<boolean> {
  return (await db.query(`select 1 where ${isParent('$1', '$2')}`, [childId, person])).length > 0
}

/** Whether the child is allowed in all of these. The child must be held, or it is true only for this moment. */
export async function isAllowedInAll(db: DatabasePort, childId: ChildId, circleIds: CircleId[]): Promise<boolean> {
  const refused = await db.query(
    `select 1 from unnest($2::uuid[]) as wanted (id) where not ${isAllowedIn('$1', 'wanted.id')} limit 1`,
    [childId, circleIds],
  )
  return refused.length === 0
}

/** Whether this person sees the child in all of these. */
export async function isShownTo(
  db: DatabasePort,
  childId: ChildId,
  circleIds: CircleId[],
  person: PersonId,
): Promise<boolean> {
  const hidden = await db.query(
    `select 1 from unnest($2::uuid[]) as wanted (id) where ${isHiddenFrom('$1::uuid', 'wanted.id', '$3::uuid')} limit 1`,
    [childId, circleIds, person],
  )
  return hidden.length === 0
}

export async function isWithoutChildren(db: DatabasePort, circleId: CircleId): Promise<boolean> {
  return (await db.query('select 1 from circle where id = $1 and without_children', [circleId])).length > 0
}

export async function allowedCircles(db: DatabasePort, childId: ChildId): Promise<CircleId[]> {
  const circles = await db.query<{ id: CircleId }>(
    `select distinct circle_id as id from child_circle
      where child_id = $1 and ${isAllowedIn('$1', 'child_circle.circle_id')} order by 1`,
    [childId],
  )
  return circles.map(({ id }) => id)
}
