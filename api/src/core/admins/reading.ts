import type { AdminCase, Input, Output, PersonId } from '@anvaya/shared'
import type { DatabasePort, SignInPort } from '../../integrations/ports'
import { microseconds, pageFrom, placeIn } from '../page'
import type { Place } from '../page'
import { ownWords } from '../safety'
import type { SharedFile } from '../safety'
import { bringUpToDate, readAsItWas } from './as-it-was'
import { askedWaiting, findAsked, readAsked, seeAsked } from './asked-back'
import { findCase, MAY_SEE, SHOWN, WAITS } from './case'
import type { Case } from './case'
import { createCopies } from './copies'
import type { CopiesNeeds } from './copies'
import { writeDown } from './records'

export interface ReadingNeeds extends CopiesNeeds {
  signIn: Pick<SignInPort, 'emailOf'>
  linkSecret: string
}

interface Kept {
  words: string | null
  files: Pick<SharedFile, 'path' | 'kind'>[]
}
/** As many as an admin is shown of what its author changed. All of it is kept. */
const MOST_EARLIER = 10
/** What may be about a child comes before everything else, whatever came later. */
const AT = `(${microseconds('opened_at')} + case why when 'child' then 4000000000000000 else 0 end)`

/** What admins may see. Each look at a thing, and at whose it is, is written down before they get it. */
export function createReading(needs: ReadingNeeds) {
  const { db, signIn, linkSecret } = needs
  const copyOf = createCopies(needs)
  const see = async (admin: PersonId, caseId: string): Promise<AdminCase | null> => {
    const [found] = await db.query<AdminCase>(`select ${SHOWN} from admin_case where id = $2 and ${MAY_SEE}`, [
      admin,
      caseId,
    ])
    return found ?? null
  }

  /** Null once its author has said something else, or it has gone. What may involve a child is kept as it was. */
  async function readWhole({ id, what, content, childCaseId, part }: Case): Promise<Kept | null> {
    if (childCaseId === null) return readNow({ what, content })
    // A yes to a picture is for all that stands beside it now, so that is what they read.
    return (part === null ? null : await readNow({ what, content })) ?? readChildCase(db, id)
  }

  async function readNow({ what, content }: Pick<Case, 'what' | 'content'>): Promise<Kept | null> {
    const thing = await readAsItWas(db, linkSecret, { what, content })
    if (!thing) return null
    return {
      words: ownWords(thing).join('\n\n') || null,
      files: thing.files.filter(({ status }) => status === 'ready'),
    }
  }

  async function withLinks({ words, files }: Kept) {
    const shown = []
    for (const file of files) {
      const link = await copyOf(file)
      if (link) shown.push({ kind: file.kind, ...link })
    }
    return { words, files: shown }
  }

  async function lookAsked(admin: PersonId, id: string): Promise<Output<'lookAtCase'> | 'not_found'> {
    const asked = await findAsked(db, admin, id)
    const whole = asked && (await readAsked(db, linkSecret, admin, asked))
    return whole ? { ...(await withLinks(whole)), earlier: [] } : 'not_found'
  }

  return {
    async see(admin: PersonId, caseId: string) {
      await bringUpToDate(db, linkSecret, caseId)
      return (await see(admin, caseId)) ?? seeAsked(db, admin, caseId)
    },

    /** What still waits, first what may be about a child, and then the last one first. Null when `before` is no place in the list. */
    async waiting(admin: PersonId, { before, limit }: Input<'seeCases'>): Promise<Output<'seeCases'> | null> {
      const from = placeIn(before)
      if (from === undefined) return null
      const rows = await db.query<AdminCase & Place>(
        `select ${SHOWN}, ${AT}::text as at from admin_case
          where ${WAITS} and ($2::bigint is null or (${AT}, id) < ($2::bigint, $3::uuid))
          order by ${AT} desc, id desc limit $4`,
        [admin, from?.at ?? null, from?.id ?? null, limit + 1],
      )
      const both = [...rows, ...(await askedWaiting(db, admin, from, limit + 1))].toSorted(lastFirst)
      const { shown, next } = pageFrom(both.slice(0, limit + 1), limit)
      return { items: shown, next }
    },

    /** A child case opens only for whoever says that they mean to. */
    async look(
      admin: PersonId,
      { caseId, mayShowAChild }: Input<'lookAtCase'>,
    ): Promise<Output<'lookAtCase'> | 'not_found' | 'child_case'> {
      await bringUpToDate(db, linkSecret, caseId)
      const found = await findCase(db, admin, caseId)
      if (!found) return lookAsked(admin, caseId)
      if (!found.isHere) return 'not_found'
      if (found.why === 'child' && !mayShowAChild) return 'child_case'
      const whole = await readWhole(found)
      if (!whole) return 'not_found'
      await writeDown(db, admin, 'looked', found)
      const earlier = []
      for (const before of found.childCaseId === null ? [] : await readEarlier(db, found, whole)) {
        earlier.push(await withLinks(before))
      }
      return { ...(await withLinks(whole)), earlier }
    },

    /** Null for any other case, as if it weren't there. */
    async whoItIs(admin: PersonId, { caseId, because }: Input<'askWhoItIs'>): Promise<Output<'askWhoItIs'> | null> {
      const found = await findCase(db, admin, caseId)
      if (!found || !['child', 'order'].includes(found.why)) return null
      await writeDown(db, admin, 'asked_who', found, { because })
      const [author] = await db.query<{ name: string | null; loginId: string | null }>(
        `select coalesce(person.wanted_name, person.name, kept.author_name) as name, login_id as "loginId"
           from admin_case left join person on person.id = admin_case.author_id
           left join child_case kept on kept.id = child_case_id
          where admin_case.id = $1`,
        [caseId],
      )
      if (found.authorId === null || !author?.name) return { people: [] }
      const email = author.loginId === null ? null : await signIn.emailOf(author.loginId)
      return { people: [{ as: 'Person A', personId: found.authorId, name: author.name, email }] }
    },
  }
}

/** As the database puts them in order. */
function lastFirst(one: Place, other: Place): number {
  const between = BigInt(other.at) - BigInt(one.at)
  if (between !== 0n) return between > 0n ? 1 : -1
  return one.id < other.id ? 1 : -1
}

/** As SQL over `child_case` and `admin_case`. A picture can have come beside a name since the case began, or gone. */
const KEPT = `words, coalesce((select json_agg(json_build_object('path', path, 'kind', coalesce(file_kind, 'picture')) order by place)
              from unnest(paths, file_kinds) with ordinality as one (path, file_kind, place)
             where path is not null), '[]') as files`

/**
 * What was kept for its other cases, and each name that stood beside the same picture when somebody spoke of it. Each of
 * them once, and not what the admin is reading already.
 */
const readEarlier = (db: DatabasePort, { id, what }: Case, { words, files }: Kept) =>
  db.query<Kept>(
    `select ${KEPT} from child_case kept
       join (select paths as those from child_case where id = (select child_case_id from admin_case where id = $2)) now
         on array_remove(kept.paths, null) <> $5::text[] or words is distinct from $4
       cross join lateral (
         select opened_at, file_kinds from admin_case
          where thing_id = $1 and (case when id = $2 then kept.paths = now.those else child_case_id = kept.id end)
          order by id = $2, opened_at desc limit 1) of_case
      where thing_id = $1 order by opened_at desc, found_at desc limit $3`,
    [what.id, id, MOST_EARLIER, words, files.map(({ path }) => path)],
  )

/** Even when the thing itself has gone. */
async function readChildCase(db: DatabasePort, caseId: string) {
  const [kept] = await db.query<Kept>(
    `select ${KEPT}
       from admin_case join child_case kept on kept.id = child_case_id where admin_case.id = $1`,
    [caseId],
  )
  return kept ?? null
}
