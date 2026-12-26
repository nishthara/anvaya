import type { SafetyThing } from '@anvaya/shared'
import type { DatabasePort } from '../../integrations/ports'
import { contentOf, readThing } from '../safety/things'

interface Asked {
  id: string
  what: SafetyThing
  content: string
}

/**
 * The admins were asked about something as it was. Once its author changes that, or something in it, the question ends, and
 * its author reads so. They can ask anew when it is as it was. Says whether any has ended.
 */
export async function endIfChanged(tx: DatabasePort, linkSecret: string, { id }: { id: string }): Promise<boolean> {
  const asked = await tx.query<Asked>(
    `select id, json_build_object('kind', kind, 'id', thing_id) as what, content from taken_down
      where admins_said = 'waiting' and (thing_id = $1 or thing_id in (select memory_id from memory_thing where post_id = $1))
      order by id`,
    [id],
  )
  let hasEnded = false
  for (const { id: askedId, what, content } of asked) {
    const thing = await readThing(tx, what)
    if (thing && (await contentOf(linkSecret, thing)) === content) continue
    await tx.query(
      `update taken_down set admins_said = 'ended', version = version + 1 where id = $1 and admins_said = 'waiting'`,
      [askedId],
    )
    hasEnded = true
  }
  return hasEnded
}
