import type { SayToTrouble } from '../say-to'
import { byPeople, say } from '../say'

/** Something for one person about a story. */
export const saying = {
  sayTo: {
    open: say('Say something only to {name}'),
    only: byPeople(say('Only {name} hears it.')),
    later: byPeople(say('{name} can hear it after joining.')),
    invite: say('Invite {name}'),
    idle: 'Press and talk',
    write: 'Write instead',
    words: 'What you want to say',
    send: say('Send it to {name}'),
    sending: 'Sending…',
    sent: byPeople(say('Sent. Only {name} hears it.')),
    /** Instead of `sent`, while they haven't joined. */
    kept: byPeople(say('It is kept for {name}, who can hear it after joining. Nobody else can.')),
    back: 'Back to the story',
    trouble: {
      offline: 'No connection. What you said is still here.',
      signed_out: 'You were signed out. Sign in, and it goes. What you said is still here.',
      check_needed: 'One thing first.',
      being_checked: byPeople('Your story is still being checked. You can write again after that.'),
      said_not_them: "You said that this isn't them, so nothing private can go there.",
      you_blocked_them:
        'You have blocked them, so nothing goes there. Unblock them first if you want to say something.',
      not_open: "That isn't possible here any more. What you said is still here.",
      too_many_files: 'You have sent as much as one can in a day. Try again tomorrow, or write it instead.',
      storage_full: 'There is no more room for your recordings. Delete one first, or write it instead.',
      too_long: 'That is too long to share. Please record a shorter one.',
      failed: "That didn't work. What you said is still here. Please try again in a moment.",
    } satisfies Record<SayToTrouble, unknown>,
  },
}
