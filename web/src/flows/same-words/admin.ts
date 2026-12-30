import type { AdminCase, AdminClosure, AdminRecord, DecisionReason, SafetyReason } from '@anvaya/shared'
import type { AdminTrouble, Because, Closable, WhoseDoubt } from '../admin-state'
import { byPeople, say } from '../say'

const CHILD = {
  child_shown: 'Others in that circle can see the child now.',
  child_hidden: 'Only the parents see the child in that circle now.',
}

/** What the two admins see. */
export const admin = byPeople({
  /** On home, for the two of them alone. It says no more, because somebody may stand beside them. */
  somethingWaits: 'Something waits for you to look at.',
  title: 'What waits',
  none: 'Nothing waits.',
  older: 'Show more',
  leave: 'Stop',
  back: 'Back to what waits',
  invitation: 'A name in an invitation',
  why: {
    disputed: 'Whoever shared it asks for a look',
    child: 'A child may be in it',
    reported: 'Somebody reported it',
    order: 'An authority has ordered it',
    taken_down: 'Somebody took it out of one circle, and whoever shared it asks for it back. Nobody reported it',
  } satisfies Record<AdminCase['why'], string>,
  door: {
    title: 'Show that it is you',
    text: 'Everything closes by itself after 15 minutes.',
    over: 'Your 15 minutes are over.',
    password: 'Your password',
    byPhone: 'Your phone asks you.',
    enter: 'Go on',
  },
  reasons: 'What the check said',
  noReasons: 'The check gave no reason.',
  reason: {
    family_life: 'It is about family life',
    medical: 'It is about health',
    faith_or_custom: 'It is about faith or a custom',
    history_or_fiction: 'It is history, or made up',
    joke_or_anger: 'It is a joke, or said in anger',
    meant_to_harm: 'It is meant to harm',
    explicit: 'It shows or says it openly',
    without_consent: 'Somebody in it may not have agreed',
    asks_for_money: 'It asks for money',
    cannot_tell: "The check can't tell",
  } satisfies Record<SafetyReason, string>,
  heldBefore: say('From the same person, held before: {count}'),
  inYourCircle: 'You are in a circle where it was shared.',
  notYours: "You can't decide about this one. Please leave it to the other person.",
  look: 'Look at it',
  written: 'We write down that you looked.',
  child: {
    title: 'A child may be in it',
    text: 'It may be hard to see. Look only if you have to decide about it.',
    yes: 'Show it',
    no: 'Not now',
  },
  evidence: 'What was shared',
  before: {
    title: 'What it said before',
    one: 'One answer is for all of it.',
    open: '“Let it be seen” opens only the newest. What it said before stays closed.',
    closed: '“Keep it closed” closes all of it.',
  },
  empty: 'There are no words or files in it.',
  broken: "This file can't be shown.",
  /** Of what somebody reported. */
  others: { see: 'Others can still see it.', dont: "Others can't see it now." },
  /** Of a person. */
  part: {
    name: 'Your answer is about the name. A no holds whatever stands beside it.',
    picture: 'Your answer is about the picture. A no holds for this picture.',
    picture_and_name: 'Your answer is about the picture. A no holds for this picture and for the name beside it.',
  } satisfies Record<NonNullable<AdminCase['part']>, string>,
  /** Below that, but only when it is true. */
  yesOpensAll: 'A yes opens all that you see here.',
  leaveOpen: 'Leave it open',
  closeForAll: 'Close it for everybody',
  open: 'Let it be seen',
  closed: 'Keep it closed',
  did: {
    open: 'It can be seen now.',
    /** Also before an answer, while the other of the two waits for one as well. */
    needs_both: 'The name and the picture can be seen again once both have an answer.',
    /** After a yes, while something else keeps it closed. */
    saved: 'Your answer is saved.',
    closed: 'It stays closed.',
    stays_open: 'It stays open.',
    closed_for_all: 'It is closed for everybody now.',
    shut: 'It is closed for now.',
    asked_for_good: 'You asked for it to be closed for good.',
    /** Something else may still keep it closed, and nobody is told that here. */
    opened_again: 'This case no longer keeps it closed.',
    took_order: 'It is closed for everybody now.',
    ...CHILD,
  },
  reasonOf: {
    title: 'Say why, if you like',
    text: 'Only the two of you ever read it.',
    harmless: 'Nothing is wrong with it',
    does_harm: 'It does harm',
    without_a_yes: "Somebody in it didn't agree to it",
    about_a_child: 'It is about a child',
    the_law: 'The law asks for it',
    not_sure: "I'm not sure",
  } satisfies Record<DecisionReason | 'title' | 'text', string>,
  closing: {
    title: 'Close more than this',
    open: {
      account: 'The account of whoever shared it',
      circle: 'Every circle where it was shared',
    } satisfies Record<Closable, string>,
    ask: { account: 'Close their account?', circle: 'Close every circle where it was shared?' },
    means: {
      account:
        "They are signed out everywhere and can't come in. Links that they sent stop working. What they shared stays where it is. Once it is open again, they sign in as before.",
      circle:
        'Everybody in it is taken out at once, also those who did nothing wrong. Nobody can see or hear there what the family shared. Nothing is deleted.',
    },
    undo: 'Either of you can open it again.',
    now: 'Close for now',
    no: 'No, leave it open',
    state: {
      for_now: 'Closed for now.',
      waits_for_the_other_admin: 'Closed for now. One of you asked for good, and the other has to ask too.',
      for_good: 'Closed for good.',
    } satisfies Record<AdminClosure['state'], string>,
    again: 'Open it again',
    good: {
      open: 'Close it for good',
      title: 'Close it for good?',
      text: 'Once both of you have asked for this, nobody can ever open it again. Until then it stays closed for now.',
      yes: 'Yes, for good',
      no: 'No, only for now',
    },
  },
  order: {
    open: 'An authority has ordered something',
    title: 'What does the order name?',
    text: 'Only for an order from a court or another authority.',
    address: 'Its address in Anvaya',
    hint: 'For a story, a question or a reply, take the address of the page behind “Something is wrong here”.',
    wrong: "That isn't the address of anything here.",
    none: 'There is no such thing, or nobody else has ever seen it. So there is nothing to close.',
    go: 'Go on',
    ask: 'Close it for everybody?',
    means:
      "Nobody else sees it any more, and the same picture, film or voice closes everywhere else too. Whoever shared it isn't told about the order. One of you can let it be seen again.",
    yes: 'Yes, close it',
    no: 'No, go back',
  },
  records: {
    title: 'What the two of you did',
    text: 'Nobody can change it or delete it.',
    you: 'You',
    other: 'The other one',
    did: {
      came_in: 'Came in',
      looked: 'Looked at it',
      asked_who: 'Asked whose it is',
      let_through: 'Let it be seen',
      kept_closed: 'Kept it closed',
      shut: 'Closed for now',
      opened_again: 'Opened again',
      took_order: 'Took an order',
    } satisfies Record<AdminRecord['did'], string>,
    forGood: 'Asked to close for good',
    of: { account: 'An account', circle: 'A circle' } satisfies Record<Closable, string>,
    theirCircle: 'It was shared in a circle they are in',
    see: 'Go to it',
  },
  whose: {
    title: 'Whose is it?',
    text: 'Ask only for one of these reasons. We write down which one.',
    noEmail: 'No account',
  },
  /** Somebody was asked whether a child is the child of whoever says so, and didn't say yes. */
  doubt: {
    title: 'Is it really their child?',
    text: {
      said_no:
        "Somebody says that a child is theirs. Somebody else in that circle said no, or wasn't sure, about this child or another one of theirs.",
      nobody_said: 'Somebody says that a child is theirs. For seven days, nobody in that circle has said yes.',
    },
    is: CHILD,
    gone: "The child's page or the circle is gone by now, so there is nothing to show or to hide.",
    open: 'Let others see the child',
    closed: 'Show the child only to the parents',
    later: 'You can change it later.',
    who: 'Who says what?',
    as: {
      says_parent: 'Says that the child is theirs',
      said_no: "Said no, or wasn't sure",
    } satisfies Record<WhoseDoubt[number]['as'], string>,
    never: 'Never tell anybody who said no.',
    before: 'Decided before',
  },
  because: {
    police_report: 'I report it to the police',
    court_order: 'A court has ordered it',
    child_in_danger: 'A child is in danger',
  } satisfies Record<Because, string>,
  trouble: {
    wrong: "That isn't right. Please try again.",
    no_passkey: 'The phone gave no passkey. You can try again.',
    too_many_tries: 'That was tried too often. Please wait a while.',
    look_again: 'Something has changed, and nothing was decided. Please look once more.',
    not_yours: "You can't decide about this one.",
    not_possible: 'There is nothing to close or to open here any more.',
    offline: 'No connection. Please try again.',
    failed: "That didn't work. Please try again in a moment.",
  } satisfies Record<AdminTrouble, string>,
})
