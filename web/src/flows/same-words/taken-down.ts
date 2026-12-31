import type { SafetyTrouble } from '../report'
import { byPeople, say } from '../say'

const TROUBLE = {
  offline: 'No connection. Please try again once you are online.',
  signed_out: 'You were signed out. Please load this page again.',
  not_found: "It isn't there any more.",
  too_many_tries: 'That is as much as one can do in a day. Please try again tomorrow.',
  failed: "That didn't work. Please try again in a moment.",
} satisfies Record<SafetyTrouble, string>

/** What its author reads, whoever took it out, so that nobody learns that there is a child. Never add a reason. */
const RATHER_NOT = 'Somebody here would rather not have this in the circle.'

/** Of a parent, "Not right for my child", and of whoever runs the circle. For people it is always "take out". It is no report. */
export const takenDown = {
  takenDown: {
    take: byPeople({
      /** For a parent whose child is allowed there. When they run the circle too, they need only this one. */
      open: 'Not right for my child',
      stays: say(`{name} keeps it, and reads: “${RATHER_NOT}” Not who or why, and nothing about a child.`),
      /** For whoever runs the circle. */
      openToRun: 'Take it out of this circle',
      staysToRun: say(`{name} keeps it, and reads: “${RATHER_NOT}” Not who or why.`),
      title: say('Take it out of {circle}?'),
      goes: 'It goes at once, for everybody in this circle.',
      /** For a parent, about an answer or a side. */
      answerGoes: say(
        'The whole answer goes, with the voice. {name} keeps it, and nobody else finds it, not even whoever asked.',
      ),
      /** For a parent, about a question. */
      questionGoes: say(
        'The whole question goes. {name} keeps it, and nobody else finds it. An answer that is there already stays.',
      ),
      other: 'If it is harmful, please report it too.',
      /** To choose from, and none of it is needed. It is never sent or kept, so `take` doesn't get it. */
      why: {
        title: 'Do you want to say why?',
        /** For a parent only. */
        child: 'My child is in it',
        unsafe: 'It feels unsafe',
        uncomfortable: 'It feels uncomfortable',
        rather_not: "I'd rather not have it here",
        not_said: 'Rather not say',
        staysHere: say("This stays on this page. We don't keep it, and {name} never reads it."),
      },
      yes: 'Yes, take it out',
      no: 'No, leave it',
      done: 'It is out of this circle.',
      /** Below that after `unsafe`, with the way to report it. Never send one by itself. */
      alsoReport: 'Nobody learns from this that it felt unsafe. If it could harm somebody, please report it as well.',
      trouble: TROUBLE,
    }),
    /** A story is only hidden there, and whoever runs the circle can show it again. */
    story: byPeople({
      hide: 'Hide it in this circle',
      stays: say('{name} keeps it, and reads that it is hidden here and whom to contact. Not who hid it.'),
      stillHear: 'Whoever asked and whoever told it still hear it.',
      shownAgain: 'Everybody who runs this circle can show it here again.',
      yes: 'Yes, hide it',
      done: 'It is hidden in this circle.',
      /** For whoever runs the circle. */
      title: 'Stories hidden here',
      from: say('A story from {name}'),
      show: 'Show it here again',
      back: 'It is back in this circle.',
      /** For whoever told it. Never say who hid it, or that somebody did. */
      mine: say('This story is hidden in {circle}. You did nothing wrong, and it stays yours.'),
      contactOne: say('To have it back there, contact {name}, who looks after this circle.'),
      contact: say('To have it back there, contact {names}, who look after this circle.'),
      trouble: TROUBLE,
    }),
    /** For whoever took it out. */
    list: byPeople({
      title: 'What you took out',
      none: 'You have taken nothing out.',
      post: say('A post from {name}'),
      memory: say('A memory from {name}'),
      reply: say('A reply from {name}'),
      question: say('A question from {name}'),
      story: say('A story from {name}'),
      side: say('What {name} added to a story'),
      asked: say('{name} asks whether it may come back.'),
      admins: say('Somebody at Anvaya has looked at it. {name} may share it there again.'),
      /** Instead, for a reply, a question or a story. That one stands there again by itself. */
      adminsReply: 'Somebody at Anvaya has looked at it, and it stands there again.',
      /** Before they decide, once its author has asked. It may be a photo or a voice. */
      open: 'Open it first',
      opened: 'This is how it was when you took it out.',
      allow: 'It may come back',
      allowHint: say('{name} can share it there again. Nothing comes back by itself.'),
      allowReply: 'It then stands there again at once.',
      put: 'All right',
      trouble: TROUBLE,
    }),
    /** For its author. */
    mine: byPeople({
      title: say('It is not in {circle} any more'),
      text: `${RATHER_NOT} You did nothing wrong, and it stays yours.`,
      again: 'You can share it there without the picture, or once they have said yes.',
      /** Instead of `again`, when there is no picture or film in it. */
      againWithout: 'You can share it there once they have said yes.',
      /** Instead of both, for a reply, a question or a story. That one stands there again by itself. */
      againReply: 'Once they have said yes, it stands here again.',
      mayReturn: say('You can share it in {circle} again.'),
      /** Beside the button, before they tap it. Without it nobody may open anything. Never say who that is. It may stand beside something
       * else with the same photo, and what opens is what was taken out. */
      beforeThem: 'Whoever took it out may then see what they took out once more, and nothing else that you shared.',
      ask: 'Ask them',
      asked: 'They can read that you asked.',
      askAdmins: 'Ask somebody at Anvaya',
      before:
        'One of the two people who look after Anvaya then sees this, and nothing else you shared. You can ask them once.',
      yes: 'Yes, let them see it',
      waiting: 'Somebody will look at it.',
      ended: 'You have changed it since, so nobody will look at it. Put it back as it was to ask again.',
      closed: 'Somebody has looked at it. It stays out until they say yes.',
      trouble: { ...TROUBLE, changed: 'You have changed it since. Please put it back as it was, and then ask.' },
    }),
    /** When they try to share it there all the same. */
    refused: byPeople(RATHER_NOT),
  },
}
