import type { BringBackTrouble, DeleteCircleTrouble } from '../delete-circle'
import { byPeople, say } from '../say'

/** Deleting a circle, and bringing it back. The backend calls it closing. */
export const deleting = {
  deleteCircle: byPeople({
    open: 'Delete this circle',
    title: say('Delete {circle}?'),
    /** Always all of this, whatever `needs` is. */
    goes: "Everything in it goes at once, for everybody, also what you can't see yourself.",
    /** Beside `goes`. The other one is for when no number of days was chosen. */
    back: say(
      'For {days} days, everybody who runs it now can bring it back. After that, all of it is deleted for good.',
    ),
    backAnyTime: 'Everybody who runs it now can bring it back.',
    ends: "These don't come back with it: invitations, questions sent by link, letters on their way, lent voices, and what was shared there for a child.",
    keeps: 'Everybody keeps their own posts, and the letters that were sent to them alone.',
    repliesGo: 'What others said under them here goes too.',
    name: say('Type {circle} to be sure.'),
    password: 'Your password',
    yes: 'Yes, delete it',
    no: 'No, keep it',
    done: say('{circle} is deleted'),
    /** Leads to the deleted circles. */
    whereBack: 'You can bring it back on your own page.',
    trouble: {
      name: "That isn't the name of this circle.",
      has_something: 'There is something in this circle. Type its name and show that it is you.',
      wrong: "That didn't show that it is you. Please try again.",
      no_passkey: 'Your phone gave no passkey. Please try again.',
      too_many_tries: 'That was tried too often. Please wait a while.',
      not_known:
        "The connection was lost, so it isn't known yet whether the circle is deleted. Please tap again once you are online, and we look.",
      offline: 'No connection. Nothing has changed.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "That isn't possible here any more.",
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<DeleteCircleTrouble, string>,
  }),
  deletedCircles: byPeople({
    title: 'Deleted circles',
    text: 'You ran these circles, so you can bring them back.',
    none: 'There is no deleted circle that you can bring back.',
    until: say('Deleted for good on {date}'),
    bringBack: 'Bring it back',
    sure: {
      title: say('Bring {circle} back?'),
      who: 'Everybody who was in it then is in it again, and finds what was there.',
      children: 'A child is shown there only after a new yes from each parent, and then everybody there can see them.',
      yes: 'Yes, bring it back',
      no: 'No, leave it',
    },
    done: say('{circle} is back'),
    trouble: {
      too_many_circles: 'You are in as many circles as one person can be. Leave one, and then bring this one back.',
      not_known:
        "The connection was lost, so it isn't known yet whether the circle is back. If it isn't among your circles once you are online, please try again.",
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "It can't be brought back any more.",
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<BringBackTrouble, string>,
  }),
}
