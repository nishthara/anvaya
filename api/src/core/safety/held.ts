import type { PersonId, SafetyThing } from '@anvaya/shared'
import type { DatabasePort } from '../../integrations/ports'
import { noteWhatIsBeside } from './beside'
import { besideOf, holdThing, printsOf, readThing } from './things'
import type { Thing } from './things'

export interface Held {
  id: string
  /** What it was before, for something that its author has disputed. */
  status: string
  author: PersonId | null
  /** What was put there last, and what others see now. They differ while a new name waits. */
  thing: Thing
  seen: Thing
  /** What was looked at, and what others see now. */
  content: string
  shown: string
  /** Of a name: false once it was closed. Then `shown` is what stands there instead. */
  isSeen: boolean
  /** Nobody has looked at what is beside it now. */
  isBesideNew: boolean
  /** It is looked at only because somebody reported what others could see, and not because it was changed. */
  isOnlyReported: boolean
}

/**
 * Holds a thing and its check. What was here before has no fingerprint, or no check at all. It gets one now, so the next
 * report is about the same.
 */
export async function holdCheck(tx: DatabasePort, linkSecret: string, what: SafetyThing): Promise<Held | null> {
  await holdThing(tx, what)
  const thing = await readThing(tx, what)
  const seen = await readThing(tx, what, 'shown')
  if (!thing || !seen) return null
  const beside = await besideOf(linkSecret, thing)
  const author = what.kind === 'person' ? what.id : thing.author
  await tx.query(
    `insert into safety_check (${what.kind}_id, author_id, content, beside, status, opened_at) values ($1, $2, $3, $5, 'fine', now())
     on conflict (${what.kind}_id) do update set content = excluded.content
       where safety_check.content = '' or (safety_check.status = 'fine' and $4)`,
    // A question never changes, but what was kept of older ones also had in it what somebody is called.
    [what.id, author, await printsOf(linkSecret, thing), (thing.besides ?? []).length > 0, beside],
  )
  const shown = await printsOf(linkSecret, seen)
  // From before there was a note of it, while a newer one waits.
  await tx.query(`update safety_check set shown_content = $2 where ${what.kind}_id = $1 and shown_content = ''`, [
    what.id,
    shown,
  ])
  await noteWhatIsBeside(tx, linkSecret, what)
  const [check] = await tx.query<
    Pick<Held, 'id' | 'status' | 'author' | 'content' | 'isSeen' | 'isBesideNew' | 'isOnlyReported'>
  >(
    `select id, case when status = 'disputed' then coalesce(disputed_from, status) else status end as status,
            author_id as author, content, shown_content is not null as "isSeen", beside <> $2 as "isBesideNew",
            coalesce((pending->>'isOnlyReported')::boolean, false) as "isOnlyReported"
       from safety_check where ${what.kind}_id = $1 for update`,
    [what.id, beside],
  )
  if (!check) return null
  const { author: by } = check
  return {
    ...check,
    thing: { ...thing, author: by },
    seen: { ...seen, author: by },
    shown,
  }
}

/**
 * Also in what outlives the thing itself, and also once they take it back: they never decide about it. The last one comes
 * last, because messages to the admins are counted for each person they come from.
 */
export async function rememberWhoReported(tx: DatabasePort, { id, thing }: Held, by: PersonId): Promise<void> {
  await tx.query('update safety_check set reporters = array_append(array_remove(reporters, $2), $2) where id = $1', [
    id,
    by,
  ])
  await tx.query(
    'update admin_case set reported_by = array_append(array_remove(reported_by, $2), $2) where thing_id = $1',
    [thing.id, by],
  )
}
