import type { CloseAccountTrouble } from '../close-account'
import type { RecoveryTrouble } from '../recovery'
import { byPeople, say } from '../say'

const OFFLINE = 'No connection. Please try again once you are online.'
const TOO_MANY = 'That was tried too often. Please try again later.'
const FAILED = "That didn't work. Please try again in a moment."
const NO_PASSKEY = 'Your phone made no passkey, so nothing has changed.'

/** Coming back with the code on paper, and going for good. The code itself is shown with `recovery`. */
export const backAndGone = {
  comeBack: {
    open: 'I have a recovery code',
    label: 'Type the code you wrote down',
    hint: 'This phone then opens your account, and every other phone is signed out.',
    go: 'Go on',
    going: 'One moment…',
    notHere: "This phone can't keep a passkey, so the code doesn't work here. Please try another phone.",
    trouble: {
      wrong: "That code isn't right. Please look at it once more.",
      maybe_back:
        "The connection was lost, and your code may have worked already. Try to sign in with the passkey on this phone, and then get a new code. If that doesn't work, type this one again.",
      no_passkey: `${NO_PASSKEY} Your code still works.`,
      too_many_tries: TOO_MANY,
      offline: OFFLINE,
      failed: FAILED,
    } satisfies Record<RecoveryTrouble, string>,
  },
  closeAccount: {
    open: 'Close my account',
    title: 'Close your account for good?',
    text: byPeople(
      "Everything you told, shared and recorded goes. Only a question that somebody has answered stays with their answer, also when you asked it aloud, but without your name. A circle with nobody else in it goes too. This can't be undone.",
    ),
    child: byPeople('The page of a child whom only you look after goes too.'),
    yes: 'Yes, close it for good',
    no: 'No, keep it',
    closing: 'One moment…',
    nobodyElseRuns: say('Nobody else runs {circles}. Let somebody else run it first, or delete it.'),
    closed: 'Your account is closed.',
    trouble: {
      wrong: "That password isn't right. Nothing has been closed.",
      no_passkey: "Your phone didn't show that it is you. Nothing has been closed.",
      nobody_else_runs: 'There is a circle that nobody else runs. Let somebody else run it first, or delete it.',
      too_many_tries: TOO_MANY,
      not_known:
        "The connection was lost, so it isn't known yet whether your account is closed. Please tap again once you are online, and we look.",
      offline: 'No connection. Nothing has been closed.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: FAILED,
      failed: FAILED,
    } satisfies Record<CloseAccountTrouble, string>,
  },
}
