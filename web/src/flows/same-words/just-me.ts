import type { JustMeTrouble } from '../just-me'
import { byPeople, say } from '../say'

/** The page that only its owner sees, and what they add to it. */
export const justMe = {
  justMe: {
    title: 'Just me',
    /** On the door from home, in the middle of their circles. */
    you: 'You',
    onlyYou: byPeople('Only you see what is here.'),
    text: 'Your journal, your memories, and what you added from your circles.',
    none: 'Nothing is here yet.',
    add: 'Add to Just me',
    adding: 'One moment…',
    /** Before they add it, and only where `mayGo` says so. Later it goes without a word. */
    mayGo: byPeople('If it is taken back, or you leave that circle, it goes from Just me too.'),
    isIn: byPeople('It is in Just me now. Nobody is told.'),
    takeOut: 'Take it out of Just me',
    isOut: byPeople("It isn't in Just me any more. Where it was shared, it stays."),
    /** While they share a page of their journal. */
    stays: byPeople('It stays in Just me too.'),
    from: say('From {circles}'),
    alsoIn: say('Also in {circles}'),
    /** A letter to one person. */
    betweenTwo: byPeople('Between the two of you'),
    inNone: 'In none of your circles now',
    trouble: {
      offline: 'No connection. Please try again.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "It isn't here any more.",
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<JustMeTrouble, string>,
  },
}
