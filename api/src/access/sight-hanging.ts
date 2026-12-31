import type { DatabasePort } from '../integrations/ports'
import type { Seen } from './sight-looking'

/**
 * A story takes its question, the replies, what is read aloud of it and its words along. The question may be in another
 * thread: whoever hears a side hears the one it was told under. A post, a memory and a letter take their replies along, and
 * all of them what whoever took them out may open again.
 */
export async function withWhatHangsOn(tx: DatabasePort, things: readonly Seen[]): Promise<Seen[]> {
  const all = await withStory(tx, things)
  return [...all, ...(await hangsOn(tx, all))]
}

function hangsOn(tx: DatabasePort, things: readonly Seen[]): Promise<Seen[]> {
  const above = things
    .filter(({ kind }) => kind === 'post' || kind === 'memory' || kind === 'letter' || kind === 'turn')
    .map(({ id }) => id)
  if (above.length === 0) return Promise.resolve([])
  return tx.query(
    `with reply as (select id from post where under_post = any($1::uuid[])
       union all select id from post where under_memory = any($1::uuid[])
       union all select id from post where under_letter = any($1::uuid[]))
     select 'post' as kind, id from reply
     union all select 'taken_down', id from taken_down
      where may_be_opened and thing_id in (select unnest($1::uuid[]) union all select id from reply)`,
    [above],
  )
}

async function withStory(tx: DatabasePort, things: readonly Seen[]): Promise<Seen[]> {
  const turns = things.filter(({ kind }) => kind === 'turn').map(({ id }) => id)
  if (turns.length === 0) return [...things]
  const more = await tx.query<{ kind: 'thread' | 'turn' | 'reading' | 'word'; id: string }>(
    `with near as (select thread.* from thread join turn on turn.thread_id = thread.id where turn.id = any($1::uuid[])),
          told as (select turn.id, thread_id from turn join thread on thread.id = turn.thread_id
                    where thread.gathering_id in (select gathering_id from near) or thread.id in (select told_under from near))
     select 'turn' as kind, id from told
     union all select distinct 'thread', thread_id from told
     union all select 'reading', id from reading where turn_id in (select id from told)
     union all select 'word', id from kept_word where turn_id in (select id from told)`,
    [turns],
  )
  return [...things.filter(({ kind }) => kind !== 'turn'), ...more]
}
