import type { PageTrouble } from '../page'
import { byPeople, say } from '../say'

/** The words of a story that a family keeps. */
export const ourWords = {
  ourWords: {
    title: 'Our words',
    none: 'No words yet. Open a story, tap a word, and keep it.',
    hint: 'Tap a word to hear it.',
    hear: 'Hear it',
    hearOne: say('Hear “{word}”'),
    meaning: 'What it means, says AI:',
    keep: 'Keep this word',
    everybody: byPeople(say('Everybody in {circle} sees it among your words.')),
    kept: 'Kept',
    letGo: 'Let it go',
    stays: 'It stays among your words while somebody else keeps it.',
    close: 'Close',
    toStory: 'To the story',
    trouble: {
      offline: 'No connection. Please try again once you are online.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "That isn't possible here any more.",
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<PageTrouble, string>,
  },
}
