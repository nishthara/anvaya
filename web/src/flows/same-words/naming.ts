import type { Named } from '../naming'
import { byPeople, say } from '../say'

/** What somebody is called: by one person alone, or by everybody while they can't say it themselves. */
export const naming = {
  naming: {
    call: {
      open: say('What do you call {name}?'),
      hint: byPeople(
        "The others in the circle don't see this. A private link you send them greets them with it. You can leave it empty.",
      ),
    },
    about: {
      open: say('Correct the name or language of {name}'),
      hint: byPeople('Once they have joined, only they can change it. Others see a new name as soon as it is checked.'),
      /** In place of `is`, for whoever still had this open. */
      hasJoined: 'They have joined since, so only they can change this now.',
    },
    save: 'Save',
    not: 'Not now',
    is: {
      working: 'Saving…',
      saved: 'Saved.',
      name: "That can't be a name. Please write it without a web address.",
      offline: 'No connection. Please try again once you are online.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "That isn't possible here any more.",
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<Named['is'], string>,
  },
}
