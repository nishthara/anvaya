import type { AdminCase, Input, Output, PersonId, Profile } from '@anvaya/shared'
import type { DatabasePort, SignInPort } from '../../integrations/ports'
import type { Messages } from '../messages'
import { HAS_ASKED } from './asked-back'
import { HAS_CASE, isTheirs } from './case'
import { createClosures } from './closures'
import type { ClosuresNeeds } from './closures'
import { createDeciding } from './deciding'
import type { DecidingNeeds } from './deciding'
import { createDoubts, HAS_DOUBT, isHiddenFromAdmin } from './doubts'
import { createReading } from './reading'
import type { ReadingNeeds } from './reading'
import { readRecords } from './records'
import { createSessions } from './sessions'

export { childrenOf, parentsOf } from './case'
export { createTellAdmins } from './opening'
export type { TellAdmins } from './opening'
export { endingAdminsToo } from './ending'

export interface AdminsNeeds
  extends DecidingNeeds, ReadingNeeds, Pick<ClosuresNeeds, 'shareWaitMinutes' | 'hangUp' | 'phones' | 'report'> {
  /** Without any, everything else works. */
  admins?: readonly string[]
  signIn: Pick<SignInPort, 'emailOf' | 'endSessions' | 'endPasswordResets'>
  messages: Pick<Messages, 'caseWaits'>
}

/**
 * For each reason and each person it comes from, so that nobody fills an inbox, or keeps the admins from hearing of what
 * somebody else says. After these comes one more, which says that more is waiting.
 */
const MESSAGES_A_DAY = 5

/**
 * The two who run Anvaya, and what waits for them. `can()` has never heard of them: they see one thing at a time, and
 * nothing around it. Owns: admin_case, admin_closure, admin_session, admin_record.
 */
export function createAdmins({ admins = [], ...others }: AdminsNeeds) {
  const needs = { ...others, admins }
  const { db, messages, counting } = needs
  return {
    sessions: createSessions(needs),
    reading: createReading(needs),
    closures: createClosures(needs),
    doubts: createDoubts(needs),
    records: (admin: PersonId, paging: Input<'seeRecords'>) => readRecords(db, admin, paging),
    ...createDeciding(needs),

    /** For home, where they have proved nothing. So it says no more than that, and nobody else is even asked about. */
    async withWhatWaits(personId: PersonId, profile: Profile): Promise<Output<'seeProfile'>> {
      if (!admins.includes(personId)) return profile
      const [found] = await db.query<{ waits: boolean }>(
        `select ${HAS_CASE} or ${HAS_ASKED} or ${HAS_DOUBT} as waits`,
        [personId],
      )
      return found?.waits ? { ...profile, somethingWaits: true } : profile
    },

    /** Says to each of them that something waits, and nothing about it. */
    async tell(caseId: string): Promise<void> {
      const named = await db.query<{
        id: PersonId
        loginId: string
        why: AdminCase['why'] | 'doubt'
        since: string
        from: string
      }>(
        `select person.id, login_id as "loginId", why, opened_at::text as since,
                coalesce(case why when 'child' then said_child[cardinality(said_child)] when 'disputed' then author_id
                                  when 'reported' then reported_by[cardinality(reported_by)] end::text, '') as "from" from admin_case, person
          where admin_case.id = $2 and person.id = any($1::uuid[]) and login_id is not null
            and not ${isTheirs('person.id')}
         union all
         select person.id, login_id, 'doubt', opened_at::text, coalesce(said_no[cardinality(said_no)], about[1], person.id)::text from child_doubt, person
          where child_doubt.id = $2 and person.id = any($1::uuid[]) and login_id is not null
            and not ${isHiddenFromAdmin('person.id')}
         union all
         select person.id, login_id, 'taken_down', admins_asked_at::text, author_id::text from taken_down, person
          where taken_down.id = $2 and person.id = any($1::uuid[]) and login_id is not null and person.id <> author_id
         order by id`,
        [admins, caseId],
      )
      for (const { id, loginId, why, since, from } of named) {
        const tells = (kind: string, most: number, isLast: boolean) =>
          counting.within(
            [{ kind: `${kind}/${why}`, of: `${id}/${from}`, most }],
            () => messages.caseWaits({ key: `${caseId}/${since}/${id}`, loginId, isLast }),
            () => true,
          )
        if ((await tells('admin_message', MESSAGES_A_DAY, false)) !== 'too_many_tries') continue
        await tells('admin_last_message', 1, true)
      }
    },
  }
}

export type Admins = ReturnType<typeof createAdmins>

/** Somebody who was here without a login turns out to have an account. */
export async function handOverCases(tx: DatabasePort, before: PersonId, now: PersonId): Promise<void> {
  await tx.query('update admin_case set author_id = $2 where author_id = $1', [before, now])
}
