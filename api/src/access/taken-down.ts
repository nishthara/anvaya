import { TakenDownId } from '@anvaya/shared'
import type { CircleId, PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'

export type CanBeDown = 'post' | 'memory'
/** A letter to everyone in a circle isn't taken down itself, but it can't bring back there what was. A turn has one circle, too. */
type Brings = CanBeDown | 'letter' | 'turn'

export const MAKER = { post: 'author_id', memory: 'owner_id', letter: 'from_id', turn: 'author_id' } as const
const FILES = { post: 'post_media', memory: 'memory_thing', letter: 'letter_media' } as const
/** Every file in a thing, as SQL over its id. A recording counts once there is a file beside it. */
export const filesOf = (kind: Brings, id: string) =>
  kind === 'turn'
    ? `select media_id from turn_media where turn_id = ${id}
       union all select recording.id from turn told join media recording on recording.path = told.audio_path
         where told.id = ${id} and told.has_files`
    : `select media_id from ${FILES[kind]} where ${kind}_id = ${id}`

/** As SQL over a row of `media`: what a file too big to be read whole is known by, and null for any other. */
export const AS_BIG_AS = 'as_big_as(media)'

/** The one rule for a file, wherever it is, as SQL over a row of `media` and one of `taken_down`: it is one of those that went. */
const isOneOfIts = (file: string, down: string) =>
  `(${file}.path = any(${down}.paths) or ${file}.print = any(${down}.prints))`

/**
 * Whether a thing is what somebody took down, or has one of the same files in it, as SQL over a row of `taken_down` under
 * this name. Without any file, it is that one thing whatever it says now, and the same words anew. A function: see 0300.
 */
export const isSameAs = (down: string, kind: Brings, id: string) => `is_same_as(${down}, '${kind}', ${id}::uuid)`

/**
 * The same for each of many, which costs far less: what names no file is only the same as itself, or as the same words,
 * so the others needn't be asked about. `said` is what the thing says now, from its row of `safety_check`.
 */
const isSameAsAny = (down: string, kind: Brings, id: string, said: string) =>
  `((cardinality(${down}.paths) > 0 or ${down}.thing_id = ${id} or ${down}.content = ${said}) is true and ${isSameAs(down, kind, id)})`

/** For each thing by itself. Otherwise Postgres may put together everything that was taken down anywhere. */
const BY_ITSELF = 'offset 0'
const itsWords = (kind: Brings) => `left join safety_check said on said.${kind}_id = brought.id`

/** Whether a parent took it down there, or a core member out, as SQL over a row of `post_circle` or `memory_circle` under this name. */
export const isDownIn = (shared: string, kind: CanBeDown) => `exists (
  select 1 from ${kind} brought join taken_down down on down.author_id = brought.${MAKER[kind]} ${itsWords(kind)}
   where brought.id = ${shared}.${kind}_id and down.circle_id = ${shared}.circle_id and down.lifted_at is null
     and ${isSameAsAny('down', kind, 'brought.id', 'said.content')} ${BY_ITSELF})`

/** The same for a letter to everyone in a circle, as SQL over its id. One to somebody alone is between those two. */
export const bringsItBack = (letter: string) => `exists (
  select 1 from letter brought join taken_down down on down.circle_id = brought.circle_id and down.author_id = brought.from_id
    ${itsWords('letter')}
   where brought.id = ${letter} and brought.to_everyone and down.lifted_at is null
     and ${isSameAsAny('down', 'letter', 'brought.id', 'said.content')} ${BY_ITSELF})`

/**
 * The same for what was asked or told, as SQL over a turn under this name, and `thread`. Never for one without a photo, a
 * film or a page: whoever runs the circle hides that with `takeOutStory`.
 */
export const isTurnDown = (turn: string) => `(${turn}.has_files and exists (
  select 1 from taken_down down where down.circle_id = thread.circle_id and down.lifted_at is null
     and down.author_id = ${turn}.author_id and ${isSameAsAny('down', 'turn', `${turn}.id`, 'null')}))`

/**
 * The same for the picture somebody has beside their name in a circle, as SQL over their row of `person`. After a yes it
 * stays hidden there until they choose one anew: nothing comes back by itself.
 */
export const isFaceDownIn = (person: string, circle: string) => `exists (
  select 1 from taken_down down join media face on face.id = ${person}.picture_id
   where down.circle_id = ${circle} and (down.lifted_at is null or face.created_at < down.lifted_at)
     and down.author_id = ${person}.id and ${isOneOfIts('face', 'down')})`

/** In any of these circles. The thing must be held. */
export async function isTakenDown(
  tx: DatabasePort,
  { kind, id }: { kind: CanBeDown; id: string },
  circleIds: CircleId[],
): Promise<boolean> {
  const down = await tx.query(
    `select 1 from (select $1::uuid as ${kind}_id, unnest($2::uuid[]) as circle_id) wanted where ${isDownIn('wanted', kind)}`,
    [id, circleIds],
  )
  return down.length > 0
}

/** A letter or a turn is in one circle for good. Anything else can be shared with every circle of its author's. */
const mayBeIn = (kind: Brings, circle: string) => {
  if (kind === 'turn') return `turn.has_files and thread.circle_id = ${circle}`
  return kind === 'letter' ? `letter.to_everyone and letter.circle_id = ${circle}` : 'true'
}

/**
 * What its author reads of it, as SQL over the table of its kind: one line for each circle, never who did, or why. Once it
 * may return, only until they have shared it there again. A reply or a turn is there again by itself. Null for everybody else.
 */
export const takenDownOf = (kind: Brings, isTheirs: string) => `(
  select json_agg(json_build_object('id', id, 'circleId', circle_id, 'mayReturn', "mayReturn",
           'hasAsked', asked_at is not null,
           'admins', case when admins_said in ('waiting', 'closed', 'ended') then admins_said else 'not_asked' end) order by circle_id)
    from (select distinct on (down.circle_id) down.*, not is_down as "mayReturn"
            from (select one.*, lifted_at is null and ${isSameAsAny('one', kind, `${kind}.id`, 'said.content')} as is_down
                    from taken_down one left join safety_check said on said.${kind}_id = ${kind}.id
                   where one.author_id = ${kind}.${MAKER[kind]} and ${mayBeIn(kind, 'one.circle_id')}) down
           where is_down${
             kind === 'letter' || kind === 'turn'
               ? ''
               : ` or (kind = '${kind}' and thing_id = ${kind}.id ${kind === 'post' ? 'and post.reply_in is null ' : ''}and not exists (
             select 1 from ${kind}_circle back where back.circle_id = down.circle_id and back.${kind}_id = ${kind}.id))`
           }
           order by down.circle_id, is_down desc, taken_at desc) told
   where ${isTheirs})`

/** They saw it before they took it down, and it still says the same. */
export const tookItDown = async (db: DatabasePort, personId: PersonId, id: string): Promise<boolean> =>
  (
    await db.query(
      `select 1 from taken_down down join safety_check looked on looked.thing_id = down.thing_id and looked.content = down.content
        where down.by_id = $1 and down.thing_id = $2`,
      [personId, id],
    )
  ).length > 0

/** Whether something of theirs was taken down, or they took it down. Nobody else may learn that anything was. */
export async function isOf(
  db: DatabasePort,
  whose: 'author_id' | 'by_id',
  person: PersonId,
  id: string,
): Promise<boolean> {
  if (!TakenDownId.safeParse(id).success) return false
  return (await db.query(`select 1 from taken_down where id = $1 and ${whose} = $2`, [id, person])).length > 0
}
