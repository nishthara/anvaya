import type { PersonId } from '@anvaya/shared'
import type { DatabasePort } from '../integrations/ports'
import { isClosedFile } from './safe'
import { KINDS } from './sight-kinds'
import type { Kind } from './sight-kinds'

/** Something whose sight may end or begin. Whether a letter has landed, only the app's own clock says, or without it the database's. */
export type Seen = { kind: Exclude<Kind, 'letter'>; id: string } | { kind: 'letter'; id: string; now?: Date }

/** Somebody who can see one thing. */
export interface Sees {
  kind: Kind
  id: string
  personId: PersonId
  /** In seconds since 1970, by the database's clock, for what they can only see in a moment. Null when they can now. */
  opens: number | null
}
export interface FileOf {
  kind: Kind
  id: string
  path: string
  /** Nobody may open it, not even its owner, who still sees the thing. */
  isClosed: boolean
}
export interface Sight {
  sees: Sees[]
  files: FileOf[]
}

/** The things asked about, and the app's own clock for letters. */
const ASKED = `with asked as (select kind, id from unnest($1::text[], $2::uuid[]) as asked (kind, id)),
  clock as (select coalesce($3::timestamptz, now()) as now)`
const idsOf = (kind: Kind) => `select id from asked where kind = '${kind}'`
const asked = (things: readonly Seen[]) => [
  things.map(({ kind }) => kind),
  things.map(({ id }) => id),
  things.flatMap((thing) => (thing.kind === 'letter' && thing.now ? [thing.now.toISOString()] : []))[0] ?? null,
]
const kindsIn = (things: readonly Seen[]) => [...new Set(things.map(({ kind }) => kind))]

/**
 * With what the clock opens in a moment. It begins with the people near the thing, and looks up each of them alone, however
 * many things there may be. So it never looks at everybody there is.
 */
function watchersOf(kind: Kind): string {
  const { from, people, sees, soon = { sees, opens: 'null::timestamptz' } } = KINDS[kind]
  return `select '${kind}' as kind, ${kind}.id, watcher.id as "personId", null::text as path, null::boolean as "isClosed",
            case when ${soon.opens} > clock_timestamp() then extract(epoch from ${soon.opens})::float8 end as opens
     from ${from} cross join lateral (${people}) as near (person_id) join person watcher on watcher.id = any(array[near.person_id])
    where ${kind}.id = any(array(${idsOf(kind)})) and ${soon.sees}`
}

function filesIn(kind: Kind): string[] {
  const { files } = KINDS[kind]
  if (files === null) return []
  return [
    `select '${kind}', gone.id, null::uuid, file.path,
            exists (select 1 from media where media.path = file.path and ${isClosedFile}), null::float8
       from (${idsOf(kind)}) gone cross join lateral (${files}) as file (path) where file.path is not null`,
  ]
}

/** Who can see these now. With `only`, which of these people can. */
export async function whoSees(db: DatabasePort, things: readonly Seen[], only?: readonly PersonId[]): Promise<Sees[]> {
  if (things.length === 0) return []
  const each = kindsIn(things).map(watchersOf)
  return db.query<Sees>(
    `${ASKED} select kind, id, "personId", opens from (${each.join('\nunion all\n')}) seen
      where opens is null and ($4::uuid[] is null or "personId" = any($4))`,
    [...asked(things), only ?? null],
  )
}

/**
 * Who can see these, and what files are in them. Also who can see them in a moment, because the clock may open something
 * before the change ends that this is part of. All in one question, since whatever else needs these things waits.
 */
export async function sightOf(tx: DatabasePort, things: readonly Seen[]): Promise<Sight> {
  if (things.length === 0) return { sees: [], files: [] }
  const each = kindsIn(things).flatMap((kind) => [watchersOf(kind), ...filesIn(kind)])
  const found = await tx.query<Sees | (FileOf & { personId: null })>(
    `${ASKED} ${each.join('\nunion all\n')}`,
    asked(things),
  )
  return {
    sees: found.flatMap((one) => (one.personId === null ? [] : [one])),
    files: found.flatMap((one) => (one.personId === null ? [one] : [])),
  }
}

/** The paths of every file in these. */
export async function filesOf(db: DatabasePort, things: readonly Seen[]): Promise<string[]> {
  const each = kindsIn(things).flatMap(filesIn)
  if (each.length === 0) return []
  const files = await db.query<{ path: string }>(
    `${ASKED} select distinct path from (${each.join('\nunion all\n')}) file (kind, id, person_id, path, is_closed, opens)
      cross join clock`,
    asked(things),
  )
  return files.map(({ path }) => path)
}

/** Everybody near these, and how many of them each is near to. Some may see none of them. */
export async function nearTo(db: DatabasePort, things: readonly Seen[]): Promise<{ id: PersonId; things: number }[]> {
  const each = kindsIn(things).map(
    (
      kind,
    ) => `select near.person_id from ${KINDS[kind].from} cross join lateral (${KINDS[kind].people}) as near (person_id)
      where ${kind}.id = any(array(${idsOf(kind)}))`,
  )
  return db.query(
    `${ASKED} select person_id as id, count(*)::int as things from (${each.join('\nunion all\n')}) near cross join clock
      where person_id is not null group by person_id`,
    asked(things),
  )
}

const AT_ONCE = 100

/**
 * Which of these people can see any of these. Most see one of the first, and needn't be asked about the others. After `most`
 * questions, whoever is left counts as if they did.
 */
export async function whoSeesAny(
  db: DatabasePort,
  things: readonly Seen[],
  people: readonly PersonId[],
  most: number,
): Promise<PersonId[]> {
  let left = [...people]
  let at = 0
  for (let asked = 0; at < things.length && left.length > 0 && asked < most; at += AT_ONCE) {
    asked += AT_ONCE * left.length
    const sees = new Set((await whoSees(db, things.slice(at, at + AT_ONCE), left)).map(({ personId }) => personId))
    left = left.filter((person) => !sees.has(person))
  }
  const wereAllAsked = at >= things.length
  return people.filter((person) => !wereAllAsked || !left.includes(person))
}
