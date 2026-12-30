import { isNameLet, isOfItsFiles } from '../../access/decided'
import { partsIn, pictureIn, wholeOf } from '../../access/prints'
import type { Prints } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import { holdThing, printsOf, readThing } from './things'
import type { Thing, Which } from './things'

/**
 * A city or a picture beside a name can come, change and go while an admin is asked about the name. Then whoever answers
 * has to look again, because a yes is to all that they saw. Anybody who changes a name or decides about one does this
 * first. The thing must be held.
 */
export async function noteWhatIsBeside(tx: DatabasePort, linkSecret: string, what: Which): Promise<void> {
  const now = await readBoth(tx, linkSecret, what)
  if (!now) return
  await tx.query('select 1 from safety_check where person_id = $1 for update', [what.id])
  // What goes needs no look.
  await tx.query(
    `update safety_check set shown_content = $2, content = case when status = 'fine' then $2 else content end
      where person_id = $1 and shown_content <> $2`,
    [what.id, now.seen],
  )
  // Closed before the name and the picture had a fingerprint each. An admin would find no case about one of them.
  await tx.query(
    `update safety_check set content = $2 where person_id = $1 and content = $3 and content <> $2 and pending is null`,
    [what.id, now.newest, wholeOf(now.newest)],
  )
  for (const { prints, files } of [now.ofNewest, now.ofSeen]) {
    const ofPicture = [what.id, pictureIn(prints), files.map(({ path }) => path)]
    await tx.query(YES_FROM_BEFORE, ofPicture)
    await tx.query(NO_FROM_BEFORE, ofPicture)
    await tx.query(FROM_BEFORE, ofPicture)
  }
  await tx.query(`update admin_case set name_beside = null, version = version + 1 where ${isWithoutItsName('$3')}`, [
    what.id,
    partsIn(now.newest),
    partsIn(now.seen),
  ])
  // It is counted once when a picture is deleted, and then `whole` is empty.
  await tx.query(
    `update admin_case set whole = ${WHOLE}, stood_there = ${STOOD_THERE}, name_beside = ${NAME_BESIDE}, version = version + case when whole = '' then 0 else 1 end where ${IS_BEHIND}`,
    valuesOf(what, now),
  )
}

/** The same, before anything is held. Nobody waits for it when all is as it was. */
export async function noteWhatIsBesideNow(db: DatabasePort, linkSecret: string, what: Which): Promise<void> {
  const now = await readBoth(db, linkSecret, what)
  if (!now) return
  const behind = await db.query(
    `select 1 from admin_case where ${IS_BEHIND} or ${isWithoutItsName('$4')} limit 1`,
    valuesOf(what, now),
  )
  if (behind.length === 0) return
  await db.transaction(async (tx) => {
    await holdThing(tx, what)
    await noteWhatIsBeside(tx, linkSecret, what)
  })
}

type OfOne = { prints: Prints } & Pick<Thing, 'files'>
interface Both {
  newest: string
  seen: string
  ofNewest: OfOne
  ofSeen: OfOne
}

/** Only a person has anything beside their name. */
async function readBoth(db: DatabasePort, linkSecret: string, what: Which): Promise<Both | null> {
  if (what.kind !== 'person') return null
  const [newest, seen] = [await readThing(db, what), await readThing(db, what, 'shown')]
  if (!newest || !seen) return null
  const [ofNewest, ofSeen] = [
    { prints: await printsOf(linkSecret, newest), files: newest.files },
    { prints: await printsOf(linkSecret, seen), files: seen.files },
  ]
  return { newest: ofNewest.prints, seen: ofSeen.prints, ofNewest, ofSeen }
}

const valuesOf = ({ id }: Which, { newest, seen }: Both) => [
  id,
  partsIn(newest),
  wholeOf(newest),
  partsIn(seen),
  wholeOf(seen),
]
/** As SQL over `admin_case`: the newest, if the case is about that, as an admin reads it. */
const WHOLE = 'case when content = any($2::text[]) then $3 else $5 end'
const STOOD_THERE = 'case when content = any($2::text[]) then $2::text[] else $4::text[] end'
const NAME = 'case when content = any($2::text[]) then ($2::text[])[1] else ($4::text[])[1] end'
/** Not one that others read without the picture, nor one that an admin has let through by itself. */
const NAME_BESIDE = `case when part = 'picture' and not (content <> all($4::text[]) and ${NAME} = any($4::text[]))
  and not ${isNameLet(`(${NAME.replaceAll('content', 'admin_case.content')})`)} then ${NAME} end`
const IS_BEHIND = `thing_id = $1 and decision = 'waiting' and whole is not null
  and content = any($2::text[] || $4::text[]) and (whole <> ${WHOLE} or name_beside is distinct from ${NAME_BESIDE})`
/** The picture has gone, and others go on reading the name. So a no to the one says nothing of the other. */
const isWithoutItsName = (seen: string) => `(thing_id = $1 and decision = 'waiting' and part = 'picture'
  and content <> all($2::text[] || ${seen}::text[]) and name_beside = any(${seen}::text[]))`
/** As SQL: said of the picture at $2, whose file is at $3, before it had a fingerprint of its own. */
const IS_FROM_BEFORE = `$2 <> '' and check_id = (select id from safety_check where person_id = $1) and picture_by is null
  and ${isOfItsFiles('$3')}`
/** As SQL: what an admin last answered about that, before the picture had a case of its own. */
const LAST_ANSWER = `(select id from admin_case where thing_id = $1 and whole is null and part is null and decision <> 'waiting' and stands is not null
     and not is_ordered and content in (select content from report where ${IS_FROM_BEFORE}) order by opened_at desc, id desc limit 1)`
/**
 * It holds for the picture from now on, whatever changes beside it. A yes goes on counting for all of it as it was then,
 * the name too, so the picture gets a row of its own. A no needs none: it holds for all that stands with the picture.
 */
const YES_FROM_BEFORE = `insert into admin_case
  select (jsonb_populate_record(admin_case, jsonb_build_object('id', gen_random_uuid(), 'content', $2::text, 'part', 'picture'))).*
    from admin_case where id = ${LAST_ANSWER} and stands = 'open' on conflict (thing_id, content) do nothing`
const NO_FROM_BEFORE = `update admin_case set content = $2, part = 'picture' where id = ${LAST_ANSWER} and stands = 'closed'
    and not exists (select 1 from admin_case other where other.thing_id = $1 and other.content = $2)`
/** What was said of it names its file. From now on it says so like any other. */
const FROM_BEFORE = `update report set content = $2, picture_by = by_id, by_id = null, paths = '{}', before_yes = answered,
    heard = answered or exists (select 1 from admin_case where thing_id = $1 and content = $2 and why = 'child' and decision <> 'waiting')
  where ${IS_FROM_BEFORE}
    and not exists (select 1 from report other where other.check_id = report.check_id and other.picture_by = report.by_id)`
