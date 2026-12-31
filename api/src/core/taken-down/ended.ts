import type { PersonId, SafetyThing } from '@anvaya/shared'
import { endLinksTo, tellNew } from '../../access/sight'
import type { DatabasePort } from '../../integrations/ports'
import { contentOf, readThing } from '../safety/things'

interface Asked {
  id: string
  what: SafetyThing
  content: string
  isWithAdmins: boolean
  mayBeOpened: boolean
  saysElse: boolean
  by: PersonId | null
  paths: string[]
}

/**
 * The admins were asked about something as it was. Once its author changes that, or something in it, the question ends, and
 * its author reads so. They can ask anew when it is as it was. Whoever took it out may open it only as it was, too. Says
 * whether any question to the admins has ended.
 */
export async function endIfChanged(tx: DatabasePort, linkSecret: string, { id }: { id: string }): Promise<boolean> {
  const asked = await tx.query<Asked>(
    `select id, json_build_object('kind', kind, 'id', thing_id) as what, content, admins_said is not distinct from 'waiting' as "isWithAdmins",
            may_be_opened as "mayBeOpened", says_else as "saysElse", by_id as by, paths
       from taken_down
      where (admins_said = 'waiting' or may_be_opened) and (thing_id = $1 or thing_id in (select memory_id from memory_thing where post_id = $1))
      order by id`,
    [id],
  )
  let hasEnded = false
  for (const one of asked) {
    const thing = await readThing(tx, one.what)
    const saysElse = !thing || (await contentOf(linkSecret, thing)) !== one.content
    if (one.mayBeOpened && one.saysElse !== saysElse) await opensOrCloses(tx, one, saysElse)
    if (!saysElse || !one.isWithAdmins) continue
    await tx.query(
      `update taken_down set admins_said = 'ended', version = version + 1 where id = $1 and admins_said = 'waiting'`,
      [one.id],
    )
    hasEnded = true
  }
  return hasEnded
}

/** For whoever took it out, with their links to what was in it. */
async function opensOrCloses(tx: DatabasePort, { id, by, paths }: Asked, saysElse: boolean): Promise<void> {
  await tx.query('update taken_down set says_else = $2 where id = $1', [id, saysElse])
  if (by === null) return
  if (saysElse) endLinksTo(tx, [by], paths)
  await tellNew(tx, [by])
}
