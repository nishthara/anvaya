import type { AdminCase, PersonId, SafetyCategory } from '@anvaya/shared'
import { isNameLet, isOvertaken } from '../../access/decided'
import { isOneOf, isPictureIn, nameIn, partOf, partsIn, wholeOf } from '../../access/prints'
import type { Prints } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import { circlesOf, ownWords } from '../safety'
import type { SharedFile, Which } from '../safety'
import { childrenOf, parentsOf } from './case'
import { newVersions } from './new-versions'
import { forgetTakenBack } from './taken-back'

/** Something as it was looked at, which may have changed since. */
export interface ForAdmins extends Which {
  author: PersonId | null
  content: Prints
  /** Which of these it is about. Left out, `about` says whether that is a name or the picture beside it. */
  part?: string
  about: SafetyCategory | null
  words: string[]
  besides?: string[]
  /** Others go on seeing it, if they did, because only one person said so. */
  closesNothing?: boolean
  files: Pick<SharedFile, 'path' | 'kind'>[]
}
export type Why = AdminCase['why']
export interface TellAdmins {
  (tx: DatabasePort, thing: ForAdmins, why: Why): Promise<string>
  /** A case that was decided waits once more. */
  again: (tx: DatabasePort, caseId: string) => Promise<void>
  /** Of what was reported before, somebody has taken a report back, or says it of other words now. The thing must be held. */
  forgetTakenBack: (tx: DatabasePort, thingId: string, paths: string[]) => Promise<void>
  /** Around whatever changes what is said of a thing. It must be held. */
  newVersions: <T>(tx: DatabasePort, thingId: string, change: () => Promise<T>) => Promise<T>
}

/** The one that counts most comes last. */
const WHYS: Why[] = ['disputed', 'reported', 'order', 'child']
/** These stay when the thing has gone. */
const OUTLIVES = `('order', 'child')`

/** Nobody has answered yet because of a report. What they did answer stays what it was about. */
const isUndecidedReport = `(admin_case.why = 'disputed' or (admin_case.why = 'reported' and admin_case.stands is null))`

/** One case for each thing and what it said, however many reasons there are. The thing and its check must be held. */
export function createTellAdmins(noteWaiting: (tx: DatabasePort, caseId: string) => Promise<void>): TellAdmins {
  // Not the time its transaction began: a no may have been given while it waited for the thing.
  const again = async (tx: DatabasePort, caseId: string) => {
    await tx.query(
      `update admin_case set decision = 'waiting', version = version + 1, opened_at = clock_timestamp() where id = $1`,
      [caseId],
    )
    await noteWaiting(tx, caseId)
  }
  const tell = async (tx: DatabasePort, thing: ForAdmins, why: Why) => {
    const { kind, id, author, about, files, closesNothing, ...said } = thing
    const whole = wholeOf(thing.content)
    const content = whatItIsAbout(thing, why)
    const part = whichOf(thing, content)
    const isNew = why === 'reported' && (await isAfterAYes(tx, thing, content))
    const [before] = await tx.query<Pick<AdminCase, 'why' | 'decision'>>(
      'select why, decision from admin_case where thing_id = $1 and content = $2',
      [id, content],
    )
    const childCaseId = why === 'child' ? await findChildCase(tx, id, ownWords(said), files) : null
    const [opened] = await tx.query<{ id: string }>(
      `insert into admin_case (kind, thing_id, content, author_id, why, about, child_case_id, check_id, reported_by, circle_ids, file_kinds, guardian_ids, child_marks, whole, part, stood_there, closes_nothing, name_beside)
       select $1, $2::uuid, $3, $4, $5, $6, $7, case when $5 not in ${OUTLIVES} then looked.id end,
              coalesce(looked.reporters, '{}'), array(${circlesOf({ kind }, '$2')}), $9::text[],
              array(${parentsOf(childrenOf('$2::uuid'))}), array(${childrenOf('$2::uuid')}), $10, $11, $13::text[], $14 and coalesce(${isOneOf('$3', 'looked.shown_content')}, false),
              case when not coalesce(${isOneOf('$12', 'looked.shown_content')} and not ${isOneOf('$3', 'looked.shown_content')}, false)
                    and not exists (select 1 from admin_case where thing_id = $2::uuid and ${isNameLet('$12')}) then $12 end
         from (select 1) one left join safety_check looked on looked.thing_id = $2::uuid
       on conflict (thing_id, content) do update
         set version = admin_case.version + 1, whole = excluded.whole, stood_there = excluded.stood_there,
             closes_nothing = excluded.closes_nothing and (admin_case.closes_nothing or admin_case.decision <> 'waiting' or admin_case.why <> 'child')
               and admin_case.stands is distinct from 'closed', name_beside = excluded.name_beside,
             why = case when array_position($8::text[], excluded.why) > array_position($8::text[], admin_case.why)
                        then excluded.why else admin_case.why end,
             about = case when excluded.why = 'child' then excluded.about
                          when excluded.why = 'reported' and ${isUndecidedReport} then excluded.about
                          else coalesce(admin_case.about, excluded.about) end,
             child_case_id = coalesce(admin_case.child_case_id, excluded.child_case_id),
             check_id = case when excluded.why not in ${OUTLIVES} then admin_case.check_id end,
             reported_by = admin_case.reported_by || excluded.reported_by,
             child_marks = admin_case.child_marks || excluded.child_marks,
             author_id = case when excluded.why = 'order' then excluded.author_id else admin_case.author_id end
       returning id`,
      [
        kind,
        id,
        content,
        author,
        why,
        about,
        childCaseId,
        WHYS,
        files.map((file) => file.kind),
        whole,
        part,
        part === 'picture' ? nameIn(thing.content) : null,
        partsIn(thing.content),
        closesNothing === true,
      ],
    )
    if (!opened) throw new Error('An insert returned no case')
    if (isNew || isNews(why, before)) await again(tx, opened.id)
    // Its author has gone back to what it said before, so that is what an admin is asked about.
    else if (why === 'child' && before?.decision === 'waiting') {
      await tx.query(
        `update admin_case set opened_at = clock_timestamp(), version = version + 1 where id = $1 and ${isOvertaken}`,
        [opened.id],
      )
    }
    return opened.id
  }
  return Object.assign(tell, { again, forgetTakenBack, newVersions })
}

/** An order is about all of somebody. */
const whatItIsAbout = ({ part, content, about }: ForAdmins, why: Why): string =>
  part ?? (why === 'order' ? wholeOf(content) : partOf(content, about))

/** Null when it is about all that is there. */
function whichOf({ content }: ForAdmins, part: string): AdminCase['part'] {
  if (part === wholeOf(content)) return null
  return isPictureIn(content, part) ? 'picture' : 'name'
}

/**
 * An admin had left a name open beside something else, and somebody says something of it now. That is a new question, so
 * nothing of what they said then stays.
 */
async function isAfterAYes(tx: DatabasePort, { id, content: prints }: ForAdmins, content: string): Promise<boolean> {
  if (isPictureIn(prints, content)) return false
  const over = await tx.query(
    `update admin_case set why = 'reported', stands = null, answered_for = null, child_case_id = null
      where thing_id = $1 and content = $2 and stands = 'open' and decision = 'open' and coalesce(answered_for, content) <> $3
      returning 1`,
    [id, content, wholeOf(prints)],
  )
  return over.length > 0
}

/** Whoever takes an order knows of it. That it is about a child is news, whatever was decided before. */
function isNews(why: Why, before?: Pick<AdminCase, 'why' | 'decision'>): boolean {
  if (!before || why !== 'child') return !before && why !== 'order'
  return before.decision === 'open' || before.why !== 'child'
}

async function findChildCase(tx: DatabasePort, id: string, words: string[], files: { path: string }[]) {
  const [kept] = await tx.query<{ id: string }>(
    `select id from child_case where thing_id = $1 and words is not distinct from $2 and paths = $3::text[]`,
    [id, words.join('\n\n') || null, files.map(({ path }) => path)],
  )
  return kept?.id ?? null
}
