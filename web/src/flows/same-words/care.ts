import type { CareTrouble } from '../care'
import { byPeople, say } from '../say'

/** Looking after a circle. */
export const care = {
  care: {
    title: 'Look after this circle',
    people: 'People',
    runs: 'Runs this circle',
    notJoined: 'Not joined yet',
    letRun: {
      open: say('Let {name} run it too'),
      title: say('Let {name} run it too?'),
      text: say('{name} can then invite people, take people out and delete this circle, just as you can.'),
      yes: say('Yes, let {name} run it too'),
      no: 'Not now',
    },
    stopRunning: {
      open: say('{name} no longer runs it'),
      title: say('{name} no longer runs it'),
      text: say('{name} stays in the circle. Invitations and private links from {name} stop working.'),
      yes: 'Yes',
      no: 'No, leave it',
    },
    takeOut: {
      open: say('Take {name} out'),
      title: say('Take {name} out of {circle}?'),
      text: say('From then on {name} sees nothing here. What {name} told and shared here stays.'),
      /** Only for a parent, about a child whom the one who goes looks after too. */
      ourChild: byPeople(
        say(
          "Your yes stays, but {name}'s yes for this circle ends. {child} is no longer shown here until {name} says yes again. What was shared here for {child} goes from this circle at once. A new yes doesn't bring it back.",
        ),
      ),
      yes: say('Yes, take {name} out'),
      no: say('No, {name} stays'),
    },
    leave: {
      open: 'Leave this circle',
      title: say('Leave {circle}?'),
      text: 'You see nothing here any more. What you told and shared stays. To come back, somebody has to invite you again.',
      child: byPeople(
        "If you look after a child, your yes for this circle ends. The child is no longer shown here, even if their other parent stays. What was shared here for the child goes from this circle at once. A new yes doesn't bring it back.",
      ),
      /** Only for somebody who looks after a child, so that nobody else has to wonder. */
      shelf: byPeople("Stories from here that you put on a child's shelf are taken off it too."),
      yes: 'Yes, leave',
      no: 'No, stay',
      left: say('You have left {circle}.'),
    },
    invited: {
      title: 'Invited, not joined yet',
      until: say('Until {date}'),
      takeBack: 'Take the invitation back',
      done: 'Done. The link no longer works.',
    },
    name: { label: 'Name of this circle', save: 'Save' },
    withoutChildren: {
      title: byPeople('A circle without children'),
      text: byPeople(
        "Then no child can be shown here. What was shared here for a child goes from this circle at once, and doesn't come back by itself.",
      ),
      shelf: byPeople("Stories from here are also taken off every child's shelf."),
      yes: byPeople('Yes, without children'),
      no: byPeople('No, leave it'),
    },
    working: 'One moment…',
    done: 'Done.',
    trouble: {
      nobody_else_runs: 'Nobody else runs this circle. Let somebody else run it first, or delete it.',
      five_run_it: "Five people run this circle already. There can't be more.",
      not_joined: 'Only somebody who has joined can run a circle.',
      offline: 'No connection. Please try again once you are online.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "That isn't possible here any more.",
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<CareTrouble, string>,
  },
}
