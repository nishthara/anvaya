import { z } from 'zod'
import { AdminCaseId, PersonId, ReportId } from './ids'

/** What may not reach a family. Words about oneself in `self_harm` are never held: their author is shown help. */
export const SafetyCategory = z.enum([
  'sexual',
  'child_sexual',
  'intimate',
  'violence',
  'threats',
  'self_harm',
  'fraud',
  'other',
])
export type SafetyCategory = z.infer<typeof SafetyCategory>

/**
 * One report of these already waits for the two admins, and closes nothing. Say so before it is sent. The later, the
 * more it says against whoever made it.
 */
export const TOLD_AT_ONCE = ['self_harm', 'fraud', 'violence', 'threats'] as const satisfies SafetyCategory[]
export const isToldAtOnce = (category: SafetyCategory | null) => TOLD_AT_ONCE.some((one) => one === category)

/** Why a model thinks so, from this list and nothing else. Never a sentence, which could quote the family. */
export const SafetyReason = z.enum([
  'family_life',
  'medical',
  'faith_or_custom',
  'history_or_fiction',
  'joke_or_anger',
  'meant_to_harm',
  'explicit',
  'without_consent',
  'asks_for_money',
  'cannot_tell',
])
export type SafetyReason = z.infer<typeof SafetyReason>

/**
 * What only its author hears about something that isn't there for anybody else. Left out once it is, unless there is
 * help to show. `waiting` is for money or for Sarvam. `too_long` is kept, but longer than a story may be, or than one
 * person's part of a day can check. `held` stays closed: they can take it back, change it or dispute it. `disputed` waits
 * for an admin.
 */
export const Check = z.object({
  status: z.enum(['checking', 'waiting', 'too_long', 'held', 'disputed', 'fine']),
  /**
   * Only when it is `held` or `disputed` before others could ever see it. Null when nobody could look at it, or when we
   * don't say.
   */
  about: SafetyCategory.nullable(),
  /**
   * Only when they disputed it, an admin has looked since, and it stays closed. After `twice` nobody looks again unless it
   * is changed.
   */
  answered: z.enum(['once', 'twice']).optional(),
  /** Show them where to find help, kindly, whatever the status. Nobody else is told. */
  help: z.boolean(),
})
export type Check = z.infer<typeof Check>

/**
 * What can be reported or disputed. A `person` is their name and picture, a `circle` its name, a `thread` its title, a
 * `tag` somebody's words about themselves.
 */
export const SafetyThing = z.object({
  kind: z.enum(['post', 'letter', 'memory', 'turn', 'person', 'circle', 'thread', 'tag']),
  id: z.uuid(),
})
export type SafetyThing = z.infer<typeof SafetyThing>

/** Something the reader reported. It stays hidden from them until they take the report back. */
export const Report = z.object({ id: ReportId, what: SafetyThing, reportedAt: z.iso.datetime() })
export type Report = z.infer<typeof Report>

/** That whatever they share is checked first, and by whom. Not the yes to AI, which is about everything else. */
export const Agreement = z.object({ agreedAt: z.iso.datetime().nullable() })
export type Agreement = z.infer<typeof Agreement>

/** Closing an account or a circle. For good, it needs both admins, and until then it is closed for now. */
export const AdminClosure = z.object({
  of: z.enum(['account', 'circle']),
  state: z.enum(['for_now', 'waits_for_the_other_admin', 'for_good']),
})
export type AdminClosure = z.infer<typeof AdminClosure>

/** Something that waits for an admin. Never says what it holds, whose it is, who reported it, or where it was shared. */
export const AdminCase = z.object({
  id: AdminCaseId,
  /** An invitation can't be disputed, but a name in it may be about a child. */
  kind: z.enum([...SafetyThing.shape.kind.options, 'invitation']),
  /** `taken_down`: somebody took it out of one circle, and its author asks whether it may come back. Nobody reported it. */
  why: z.enum(['disputed', 'child', 'reported', 'order', 'taken_down']),
  about: SafetyCategory.nullable(),
  /** Of both models. */
  reasons: z.array(SafetyReason),
  openedAt: z.iso.datetime(),
  decision: z.enum(['waiting', 'open', 'closed']),
  /** Grows whenever somebody adds something. A decision names the one that the admin has seen. */
  version: z.number().int(),
  /**
   * Others can see exactly this now, because one report of `TOLD_AT_ONCE` closes nothing. For `taken_down`: in another
   * circle than where it was taken out, or there again.
   */
  othersCanSee: z.boolean(),
  /** Of a reply: what it stands under, which the admin isn't shown. Null for one to a letter, and for anything else. */
  replyTo: z.enum(['post', 'memory']).nullish(),
  /** Of its own, because a page from before knows only the two above. */
  isReplyToLetter: z.boolean().optional(),
  /**
   * Of a person: what the answer is about. `picture` is one beside a name that others read all the same, so a no leaves
   * them that. Null for anything else, an order, a city, and a case from before.
   */
  part: z.enum(['name', 'picture', 'picture_and_name']).nullable(),
  /**
   * Of a person: a yes opens all that stands there now. False when anything there waits for another answer or had a no,
   * and for everything that has no `part`.
   */
  yesOpensAll: z.boolean(),
  /**
   * Of a person: nobody sees the name or the picture, and an admin is asked about the other of the two as well. They can
   * be seen again once both have an answer. Also after a yes to this one.
   */
  needsBoth: z.boolean(),
  /** It was let through and stays closed all the same, because a file in it is closed for another reason. */
  stillClosed: z.boolean(),
  /** How often something of this account was held before. */
  heldBefore: z.number().int(),
  /** False when this admin ever reported it, or it was made for a child of theirs. */
  mayDecide: z.boolean(),
  /** This admin is in a circle that it was shared with. That stops nobody, and is written down. */
  inYourCircle: z.boolean(),
  closures: z.array(AdminClosure),
})
export type AdminCase = z.infer<typeof AdminCase>

/** Why an admin decided so, from this list and nothing else. It is only written down, and no family ever reads it. */
export const DecisionReason = z.enum(['harmless', 'does_harm', 'without_a_yes', 'about_a_child', 'the_law', 'not_sure'])
export type DecisionReason = z.infer<typeof DecisionReason>

/** One line of what admins did. Nobody can change or delete one, and it quotes nothing. */
export const AdminRecord = z.object({
  id: z.uuid(),
  at: z.iso.datetime(),
  by: PersonId,
  did: z.enum(['came_in', 'looked', 'asked_who', 'let_through', 'kept_closed', 'shut', 'opened_again', 'took_order']),
  caseId: AdminCaseId.nullable(),
  /** Only for `asked_who`. */
  because: z.enum(['police_report', 'court_order', 'child_in_danger']).nullable(),
  inTheirCircle: z.boolean(),
  /** Only for `shut` and `opened_again`. */
  of: AdminClosure.shape.of.nullable(),
  /** Only for `let_through`, `kept_closed` and `shut`. Null when they gave none. */
  reason: DecisionReason.nullable(),
  /** Only for `shut`: whether they asked for good. */
  forGood: z.boolean().nullable(),
})
export type AdminRecord = z.infer<typeof AdminRecord>
