import type { Media, OpenedAgain, PersonId } from '@anvaya/shared'
import { filesIn, mayOpenAgain } from '../../access/opening-again'
import type { DatabasePort } from '../../integrations/ports'
import { MEDIA } from '../media'
import { contentOf, ownWords, readThing } from '../safety'
import type { What } from './there'

/** For whoever took it out, before they decide. Null when they may not, or it isn't as it was: nobody says which. */
export async function openAgain(
  db: DatabasePort,
  linkSecret: string,
  { by, id, now }: { by: PersonId; id: string; now: Date },
): Promise<OpenedAgain | null> {
  const [down] = await db.query<{ what: What; content: string; media: Media[] }>(
    `select json_build_object('kind', kind, 'id', thing_id) as what, content,
            (select coalesce(json_agg(file), '[]') from (
              select ${MEDIA} from media join lateral ${filesIn('taken_down')} its on its.media_id = media.id order by place) file) as media
       from taken_down where id = $1 and ${mayOpenAgain('taken_down', '$2', '$3')}`,
    [id, by, now.toISOString()],
  )
  const thing = down && (await readThing(db, down.what))
  if (!thing || (await contentOf(linkSecret, thing)) !== down.content) return null
  return { text: ownWords(thing).join('\n\n') || null, media: down.media }
}
