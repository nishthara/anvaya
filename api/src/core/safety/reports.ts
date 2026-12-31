import type { Input, Output, PersonId, Report, SafetyCategory, SafetyThing } from '@anvaya/shared'
import type { Can } from '../../access/can'
import type { Counting } from '../../access/counting'
import { startAnew } from '../../access/sight'
import { isName } from '../../access/names'
import { isPictureIn, partsIn, REPORTED_BY } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import { closedForAdmins, isOfItsFiles, seriousness } from '../../access/decided'
import type { TellAdmins } from '../admins'
import { microseconds, pageFrom, placeIn } from '../page'
import type { Place } from '../page'
import { isoTime } from '../time'
import { keepForThePolice } from './child-case'
import { createClosedFiles } from './closed-files'
import { isPictureLet, reasonToClose, sayItIsOfAChild, tellOfReports } from './closing'
import { holdCheck, rememberWhoReported } from './held'
import type { Held } from './held'
import { closeName } from './opening'
import type { Opening } from './opening'
import { asksAgain, isForAdmins } from './said-to-admins'
import { createAgainstAYes } from './against-a-yes'
import { areRecognised } from './things'
import { createReach } from './reach'
import { whatIsSaidOfPerson } from './said-of-person'
import { pathsOf, whatTheySay, whoSays } from './what-they-say'
import type { Said, Who } from './what-they-say'
import { watched } from './watched'

export interface ReportsNeeds {
  db: DatabasePort
  linkSecret: string
  counting: Pick<Counting, 'within'>
  can: Can
  open: Opening
  tellAdmins: TellAdmins
  /** Tells an admin, if one has to hear of it. Nobody waits for that. */
  wake: () => void
  /** Looks at it again. Nobody waits for that. */
  look: (what: SafetyThing) => Promise<void>
  /** Nobody waits for that either. */
  settleEverywhere: () => void
  now: () => Date
}

const DAILY_MAX = 10
const REPORT = `report.id, json_build_object('kind', looked.kind, 'id', looked.thing_id) as what,
  ${isoTime('report.reported_at')} as "reportedAt"`
const FROM = 'from report join safety_check looked on looked.id = report.check_id'
const AT = microseconds('report.reported_at')

/** Nobody is told who reported something, and its author not even that anybody did. */
export function createReports(needs: ReportsNeeds) {
  const { db, linkSecret, counting, can, open, tellAdmins, wake, look, settleEverywhere, now } = needs
  const { mayReport, isOfItsPicture } = createReach(db, can, linkSecret)
  const { staysLetThrough, tellThatTheySay, hearOfPerson, askOnceMore } = createAgainstAYes(tellAdmins)
  async function find(by: PersonId, { kind, id }: SafetyThing, who: Who) {
    const [found] = await db.query<{ report: Report; category: SafetyCategory; content: string }>(
      `select (select to_json(told) from (select ${REPORT}) told) as report, report.category, report.content ${FROM}
        where looked.${kind}_id = $1 and report.${who} = $2`,
      [id, by],
    )
    return found ?? null
  }

  /**
   * Closes it when that is enough. What an admin let through stays, unless somebody says that it is about a child. Each
   * person closes exactly that so only once: after an admin has looked, they are heard again, and it stays open.
   */
  async function closeIfEnough(tx: DatabasePort, by: PersonId, held: Said, category: SafetyCategory): Promise<Closed> {
    const { id, thing, seen, shown } = held
    const sayingSo = await sayItIsOfAChild(tx, seen, shown)
    if (sayingSo.length > 0) await keepForThePolice(tx, seen)
    const isOfAChild = category === 'child_sexual'
    const isNewQuestion = category === 'intimate' && (await asksAgain(tx, held, held.part))
    if (await staysLetThrough(tx, held, by, isOfAChild)) return { again: false, kept: false }
    if (sayingSo.length === 0) {
      const again = await closeForReports(tx, held)
      if (isNewQuestion || (await isForAdmins(tx, held, category))) await tellAtOnce(tx, held, isNewQuestion)
      return { again, kept: false }
    }
    await suspectFiles(tx, held, isOfAChild ? [by, ...sayingSo] : sayingSo)
    await (isOfAChild ? tellThatTheySay(tx, held, by) : tellOfReports(tx, tellAdmins, seen, shown))
    if (isName(thing)) return { again: await closeForReports(tx, held), kept: true }
    await tx.query(
      `update safety_check set status = 'for_admin', about = 'child_sexual', pending = null, closed_since = now()
        where id = $1`,
      [id],
    )
    return { again: false, kept: true }
  }

  /** Of a person, `whatFollows` says all of it. */
  async function closePersonIfEnough(tx: DatabasePort, by: PersonId, held: Said, category: SafetyCategory) {
    const { ofAChild, suspect } = await whatIsSaidOfPerson(tx, held.seen.id, held.shown)
    if (suspect.length > 0) await suspectFiles(tx, held, suspect)
    await hearOfPerson(tx, held, by, category)
    return { again: await closeForReports(tx, held), kept: ofAChild.length > 0 }
  }

  /** Whether or not it was closed. */
  async function tellAtOnce(tx: DatabasePort, held: Said, isNewQuestion: boolean): Promise<void> {
    const caseId = await tellOfReports(tx, tellAdmins, held.seen, held.shown, held.part)
    if (caseId === null || !isNewQuestion) return
    await askOnceMore(tx, caseId)
  }

  /** Because of who says so, whatever anybody else says about it, but not what an admin let through beside a name. */
  async function suspectFiles(tx: DatabasePort, { seen, shown }: Held, sayingSo: (PersonId | null)[]): Promise<void> {
    const paths = seen.files.map(({ path }) => path)
    const by = sayingSo.find((one) => one !== null)
    if (by === undefined || (await isPictureLet(tx, seen, shown))) return
    await createClosedFiles(tx).suspect({ paths, thing: seen, by, isSaidByTwo: new Set(sayingSo).size > 1 })
  }

  /** True when it has to be looked at again. */
  async function closeForReports(tx: DatabasePort, held: Held): Promise<boolean> {
    const { status, thing, seen, shown } = held
    const why = await reasonToClose(tx, seen, shown)
    // What others see may be another name than the one that waits, and then only that one closes.
    if (why !== null && isName(thing)) await closeName(tx, thing)
    return why !== null && status === 'fine' && (await closeFor(tx, held, why))
  }

  async function closeFor(
    tx: DatabasePort,
    { id, thing, seen, shown }: Held,
    why: NonNullable<Awaited<ReturnType<typeof reasonToClose>>>,
  ): Promise<boolean> {
    const isLook = why === 'look'
    await tx.query(
      `update safety_check set status = $2, pending = $3::jsonb, attempts = 0, began_at = now(), next_try_at = now(),
              closed_since = case when status = 'fine' then now() else closed_since end
        where id = $1`,
      [id, isLook ? 'checking' : 'reported', isLook ? JSON.stringify({ ...thing, isOnlyReported: true }) : null],
    )
    if (!isLook) await tellOfReports(tx, tellAdmins, seen, shown)
    return isLook
  }

  /** What only reports had closed, once one was taken back. True when it has to be looked at first. */
  async function openAgain(tx: DatabasePort, what: SafetyThing, held: Held): Promise<boolean> {
    const why = await reasonToClose(tx, held.thing, held.content)
    if (why !== null && why !== 'look') return false
    if (why === 'look' || held.isBesideNew || !(await areRecognised(tx, held.thing.files)))
      return closeFor(tx, held, 'look')
    const closed = await closedForAdmins(tx, held.thing.id)
    await tx.query(`update safety_check set status = $2, pending = null where id = $1`, [held.id, closed ?? 'fine'])
    if (closed) return false
    await open(tx, what, held.id)
    return false
  }

  function goOn(what: SafetyThing, { again, kept }: Closed): void {
    if (again) void look(what)
    if (kept) settleEverywhere()
  }

  const save = (by: PersonId, { what, category }: Input<'report'>, before: { content: string } | null, only: boolean) =>
    db.transaction(async (tx) => {
      const checked = await holdCheck(tx, linkSecret, what)
      if (!checked || checked.author === by) return 'not_found'
      const held = await whatTheySay(tx, checked, category, by)
      if (only && before?.content !== held.part) return 'not_found'
      // Its words are gone, and what was said of them is about nothing else.
      if (what.kind === 'tag' && !held.thing.isShared) return 'not_found'
      return watched(tx, what, now(), () =>
        tellAdmins.newVersions(tx, held.thing.id, () => write(tx, by, { held, category })),
      )
    })

  async function write(
    tx: DatabasePort,
    by: PersonId,
    { held, category }: { held: Said; category: SafetyCategory },
  ): Promise<Closed & { who: Who }> {
    const who = whoSays(isPictureIn(held.shown, held.part))
    // What an admin has answered can be said anew. Whether that yes holds for it is asked afterwards.
    await tx.query(
      `insert into report (check_id, ${who}, category, content, paths, reported_at) values ($1, $2, $3, $4, $5, clock_timestamp())
         on conflict (check_id, ${who}) do update
           set category = case when ${IS_MORE_SERIOUS} or ${IS_ABOUT_OTHERS} then excluded.category else report.category end,
               content = excluded.content, paths = excluded.paths, reported_at = excluded.reported_at, answered = false, before_yes = false,
               heard = report.heard and report.content = excluded.content
           where report.content <> excluded.content or ${IS_MORE_SERIOUS} or report.answered or report.before_yes`,
      [held.id, by, category, held.part, pathsOf(held.seen)],
    )
    await tellAdmins.forgetTakenBack(tx, held.thing.id, pathsOf(held.seen))
    await rememberWhoReported(tx, held, by)
    // A picture is on too much to list, and a title isn't a thing of its own.
    if (isName(held.thing) && held.thing.kind !== 'circle') await startAnew(tx, [by])
    const close = held.thing.kind === 'person' ? closePersonIfEnough : closeIfEnough
    return { ...(await close(tx, by, held, category)), who }
  }

  return {
    /**
     * Only what reached them. It is hidden from them at once. What is new since then can be reported anew, and anything as
     * something more serious.
     */
    async report(by: PersonId, input: Input<'report'>): Promise<Report | 'not_found' | 'too_many_tries'> {
      const isOfPicture = await isOfItsPicture(by, input)
      const before = await find(by, input.what, whoSays(isOfPicture))
      const may = await mayReport(by, input, before ?? (await find(by, input.what, whoSays(!isOfPicture))))
      if (before && may === 'as_before') return before.report
      if (may === 'not_found') return 'not_found'
      const limit = { kind: 'report', of: by, most: DAILY_MAX }
      const saved = await counting.within(
        [limit],
        () => save(by, input, before, may === 'these_words'),
        (outcome) => outcome !== 'not_found',
      )
      if (typeof saved === 'string') return saved
      goOn(input.what, saved)
      wake()
      const after = await find(by, input.what, saved.who)
      return after ? after.report : 'not_found'
    },

    /** The last one first. Null when `before` is no place in the list. */
    async of(by: PersonId, { before, limit }: Input<'seeReports'>): Promise<Output<'seeReports'> | null> {
      const from = placeIn(before)
      if (from === undefined) return null
      const rows = await db.query<Report & Place>(
        `select ${REPORT}, ${AT}::text as at ${FROM}
          where ${REPORTED_BY} = $1 and ($2::bigint is null or (${AT}, report.id) < ($2::bigint, $3::uuid))
          order by ${AT} desc, report.id desc limit $4`,
        [by, from?.at ?? null, from?.id ?? null, limit + 1],
      )
      const { shown, next } = pageFrom(rows, limit)
      return { items: shown, next }
    },

    /** False when there is no such report of theirs. What only reports had closed opens again, but never `for_admin`. */
    async takeBack(by: PersonId, { reportId }: Input<'takeBackReport'>): Promise<boolean> {
      const taken = await db.transaction(async (tx) => {
        const [report] = await tx.query<SafetyThing>(
          `select looked.kind, looked.thing_id as id ${FROM} where report.id = $1 and ${REPORTED_BY} = $2`,
          [reportId, by],
        )
        const held = report && (await holdCheck(tx, linkSecret, report))
        if (!held) return null
        return watched(tx, report, now(), () =>
          tellAdmins.newVersions(tx, held.thing.id, () => undo(tx, reportId, report, held)),
        )
      })
      if (taken?.again) void look(taken.again)
      return taken !== null
    },
  }

  async function undo(
    tx: DatabasePort,
    reportId: string,
    report: SafetyThing,
    held: Held,
  ): Promise<{ again: SafetyThing | null } | null> {
    const [gone] = await tx.query<{ content: string }>('delete from report where id = $1 returning content', [reportId])
    if (!gone) return null
    await tellAdmins.forgetTakenBack(tx, held.thing.id, pathsOf(held.seen))
    // Others could see what was reported, so a second look at it needn't be waited for. One at what was changed must end.
    const isSecondLook =
      held.isOnlyReported &&
      ['checking', 'waiting'].includes(held.status) &&
      partsIn(held.content).includes(gone.content)
    if (held.status !== 'reported' && !isSecondLook) return { again: null }
    const again = await openAgain(tx, report, held)
    // Open again, its author has nothing left to ask.
    await tellAdmins.forgetTakenBack(tx, held.thing.id, pathsOf(held.seen))
    return { again: again ? report : null }
  }
}

const IS_MORE_SERIOUS = `${seriousness('excluded.category')} > ${seriousness('report.category')}`
/** As SQL, like the one above: it says something else by now. What was said of a picture stays said while that is in it. */
const IS_ABOUT_OTHERS = `(report.content <> excluded.content and not ${isOfItsFiles('excluded.paths')})`

interface Closed {
  /** Whether it has to be looked at again. */
  again: boolean
  /** What is kept for the police, and mustn't come back before it was looked at strictly. */
  kept: boolean
}
