import { PersonId } from '@anvaya/shared'
import type { Input, SafetyThing } from '@anvaya/shared'
import type { Counting } from '../../access/counting'
import { closedForAdmins } from '../../access/decided'
import { ONLY_IF_OPENED } from '../../access/opened'
import { isName } from '../../access/names'
import { isOneOf, wholeOf } from '../../access/prints'
import type { Prints } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'
import {
  areRecognised,
  besideOf,
  closeName,
  createClosedFiles,
  holdCheck,
  holdThing,
  noteWhatIsBeside,
  printsOf,
  readThing,
  reasonToClose,
  watched,
} from '../safety'
import type { Checking, Thing, Which } from '../safety'
import type { Trash } from '../trash'
import { decideAsked, findAsked } from './asked-back'
import { findCase, holdCase } from './case'
import { answer } from './answering'
import type { Case, NoCase } from './case'
import { disputeOnce } from './disputing'
import type { TellAdmins } from './opening'
import { createHolds } from './holds'
import { noteReports } from './noting'
import { writeDown } from './records'

export interface DecidingNeeds {
  db: DatabasePort
  now: () => Date
  counting: Pick<Counting, 'within'>
  linkSecret: string
  trash: Pick<Trash, 'add'>
  tellAdmins: TellAdmins
  safety: Pick<Checking, 'open' | 'recognise' | 'everywhere' | 'settleEverywhere'>
  /** Starts work on what was just opened, and tells whom it waits for. Nobody waits for it. */
  wake: () => void
}

/** As many as somebody can report. */
const DAILY_MAX = 10

/** What happens to a thing once somebody has decided. Always the thing first, then its check, then its case. */
export function createDeciding(needs: DecidingNeeds) {
  const { db, now: clock, counting, linkSecret, tellAdmins, safety, wake } = needs
  const holds = createHolds(safety.everywhere)

  /** Null when it says something else by now, or has gone. */
  async function holdLooked(tx: DatabasePort, { what, content }: Case): Promise<Looked | null> {
    const [check] = await tx.query<Looked['check']>(
      `select id, status, not coalesce(${isOneOf('$2', 'content')}, false) as "isOlder",
              coalesce(${isOneOf('$2', 'shown_content')}, status = 'fine') as "isSeen" from safety_check
        where thing_id = $1 and (${isOneOf('$2', 'content')} or ${isOneOf('$2', 'shown_content')}) for update`,
      [what.id, content],
    )
    const thing = check && (await readThing(tx, what, check.isOlder ? 'shown' : undefined))
    return thing ? { check, thing } : null
  }

  /** Whatever else keeps it closed after a yes, or `fine`. */
  async function whatCloses(tx: DatabasePort, thing: Thing, now: Prints): Promise<string> {
    const closed = await closedForAdmins(tx, thing.id)
    if (closed) return closed
    const paths = isName(thing) ? [] : thing.files.map(({ path }) => path)
    if (await createClosedFiles(tx).isClosedBesides(paths, thing)) return 'held'
    // Somebody may have said something of words that the admin didn't see.
    const isReported = thing.kind === 'person' && (await reasonToClose(tx, thing, now)) !== null
    return isReported ? 'reported' : 'fine'
  }

  async function letThrough(tx: DatabasePort, { what, content, whole }: Case, { check, thing }: Looked): Promise<void> {
    if (check.status === 'fine') return
    // Its author may have said more while it was closed, and nobody has looked at that.
    const now = await printsOf(linkSecret, thing)
    // What is closed beside it stays as it is, with its own question.
    if ((await reasonToClose(tx, thing, now)) === 'waits') return
    const closed = await whatCloses(tx, thing, now)
    // Nor has an admin seen what somebody is called beside it.
    const beside = await besideOf(linkSecret, thing)
    const isUnknown = beside !== '' || !(await areRecognised(tx, thing.files))
    const status = wholeOf(now) !== (whole ?? content) || (closed === 'fine' && isUnknown) ? 'checking' : closed
    await tx.query(
      `update safety_check set status = $2, content = $3, beside = $5, pending = $4::jsonb, attempts = 0, began_at = now(),
              next_try_at = now(), about = case when $2 in ('held', 'for_admin') then null else about end,
              opened_at = ${ONLY_IF_OPENED}
        where id = $1`,
      [check.id, status, now, status === 'checking' ? JSON.stringify(thing) : null, beside],
    )
    if (status === 'fine') await safety.open(tx, what, check.id)
  }

  /**
   * Its author has changed what a case was about, and nobody has looked at the new words. After a yes they are looked
   * at, whoever said something of the old ones, but nothing goes against an order or a no about a child. A no closes
   * what it says today, too.
   */
  async function lookAnew(tx: DatabasePort, what: Which, decision: 'open' | 'closed'): Promise<void> {
    const thing = await readThing(tx, what)
    if (!thing) return
    const closed = await closedForAdmins(tx, what.id)
    if (closed) {
      if (closed === 'for_admin' && decision === 'closed') await closeToday(tx, what)
      return
    }
    await tx.query(
      `update safety_check set status = 'checking', about = null, content = $3, beside = $4, pending = $2::jsonb,
              attempts = 0, began_at = now(), next_try_at = now()
        where thing_id = $1 and content <> '' and ((status = 'held' and about is null) or (status = 'for_admin' and $5))`,
      [
        what.id,
        JSON.stringify(thing),
        await printsOf(linkSecret, thing),
        await besideOf(linkSecret, thing),
        decision === 'open',
      ],
    )
  }

  async function settle(tx: DatabasePort, held: Case, looked: Looked, decision: 'open' | 'closed'): Promise<void> {
    const { check } = looked
    if (decision === 'closed' && check.isOlder) await closeName(tx, held.what)
    if (check.isOlder) return
    if (decision === 'open') await letThrough(tx, held, looked)
    else await close(tx, held.what, check, held.why === 'child' && !isName(held.what))
  }

  /** False when there is nothing left to decide about. */
  async function carryOut(tx: DatabasePort, held: Case, decision: 'open' | 'closed'): Promise<boolean> {
    const looked = await holdLooked(tx, held)
    if (!looked && !['child', 'order'].includes(held.why)) return false
    const older = await answer(tx, held, decision)
    await noteReports(tx, linkSecret, held, { thing: looked?.thing ?? null, isYes: decision === 'open', older })
    // First, so that nothing but another reason keeps it closed.
    await holds.decide(tx, held, decision, older)
    if (!looked) {
      await lookAnew(tx, held.what, decision)
      return true
    }
    await settle(tx, held, looked, decision)
    return true
  }

  return {
    /** Something may have changed since they looked at it. Then there is nothing here to decide any more. */
    async decide(admin: PersonId, input: Input<'decideCase'>): Promise<'decided' | 'look_again' | NoCase> {
      const { caseId, decision, version, reason } = input
      if (await findAsked(db, admin, caseId)) return decideAsked(needs, admin, input)
      const asked = decision === 'open' ? await findCase(db, admin, caseId) : null
      if (asked) await safety.recognise(asked.what)
      const decided = await db.transaction(async (tx) => {
        const found = await findCase(tx, admin, caseId)
        if (found) await holdThing(tx, found.what)
        if (found) await noteWhatIsBeside(tx, linkSecret, found.what)
        const held = await holdCase(tx, admin, caseId)
        if (typeof held === 'string') return held
        if (!held.isHere) return 'not_found'
        if (held.version !== version || held.isOvertaken) return 'look_again'
        if (!(await watched(tx, held.what, clock(), () => carryOut(tx, held, decision)))) return 'not_found'
        // A yes to the name changes what a no to the picture beside it means.
        await noteWhatIsBeside(tx, linkSecret, held.what)
        await writeDown(tx, admin, decision === 'open' ? 'let_through' : 'kept_closed', held, {
          reason: reason ?? null,
        })
        return 'decided'
      })
      if (decided !== 'decided') return decided
      safety.settleEverywhere()
      wake()
      return decided
    },

    /** Closed at once. Whoever is in it can't be the one who does that. */
    async takeOrder(admin: PersonId, what: SafetyThing): Promise<{ id: string } | NoCase> {
      const taken: { id: string } | NoCase = await db
        .transaction(async (tx) => {
          await holdThing(tx, what)
          if (!(await readThing(tx, what))?.isShared) return 'not_found'
          const checked = await holdCheck(tx, linkSecret, what)
          if (!checked) return 'not_found'
          const { thing, seen, content } = checked
          // Somebody without an account may have had their name typed by another. The order isn't about that one.
          const author = what.kind === 'person' ? PersonId.parse(what.id) : thing.author
          const id = await tellAdmins(tx, { ...thing, author, content, about: null }, 'order')
          const held = await holdCase(tx, admin, id)
          if (typeof held === 'string') throw new NotTheirs()
          const paths = [...thing.files, ...seen.files].map(({ path }) => path)
          await watched(tx, what, clock(), async () => {
            await close(tx, what, { ...checked, isSeen: true }, true)
            await holds.takeOrder(tx, id, paths)
          })
          // What an admin let through as not about a child is from now on only about the order.
          await tx.query(
            `update admin_case set decision = 'closed', stands = 'closed', is_disputed = false, is_ordered = true,
                    why = case when stands = 'open' then 'order' else why end
              where id = $1`,
            [id],
          )
          await writeDown(tx, admin, 'took_order', held)
          return { id }
        })
        .catch((error: unknown) => {
          if (error instanceof NotTheirs) return 'not_yours_to_decide'
          throw error
        })
      if (typeof taken !== 'string') safety.settleEverywhere()
      return taken
    },

    /** By its author, about what it says now. Repeating it changes nothing, and nor does a third time. */
    async dispute(author: PersonId, { what }: Input<'dispute'>): Promise<'disputed' | 'not_found' | 'too_many_tries'> {
      const limit = { kind: 'dispute', of: author, most: DAILY_MAX }
      const work = () => db.transaction((tx) => disputeOnce(tx, { linkSecret, tellAdmins }, author, what))
      const outcome = await counting.within([limit], work, (done) => done === 'disputed')
      wake()
      return outcome === 'nothing_new' ? 'disputed' : outcome
    },
  }
}

/** While it says what the case is about. */
interface Looked {
  /** `isOlder`: a newer name is looked at or held by itself. `isSeen`: others see this one. */
  check: { id: string; status: string; isOlder: boolean; isSeen: boolean }
  thing: Thing
}

/** Nothing of an order may stay behind when whoever took it is part of it. */
class NotTheirs extends Error {
  override readonly name = 'NotTheirs'
}

async function closeToday(tx: DatabasePort, what: Which): Promise<void> {
  const [check] = await tx.query<{ id: string; isSeen: boolean }>(
    `select id, status = 'fine' as "isSeen" from safety_check where thing_id = $1 and content <> '' for update`,
    [what.id],
  )
  if (check) await close(tx, what, check, true)
}

/** `isForAdmins` when only an admin can open it again, and nothing its author does. */
async function close(
  tx: DatabasePort,
  what: Which,
  { id, isSeen }: { id: string; isSeen: boolean },
  isForAdmins: boolean,
): Promise<void> {
  await tx.query(
    `update safety_check set closed_since = case when status = 'fine' then now() else closed_since end, pending = null,
            status = case when status = 'for_admin' or $2 then 'for_admin' else 'held' end
      where id = $1`,
    [id, isForAdmins],
  )
  if (isSeen) await closeName(tx, what)
}
