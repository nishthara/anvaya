import type { HelperTrouble } from '../../../web/src/flows'
import { byPeople, say } from '../../../web/src/flows/say'

/** Talking to Anvaya, for whoever finds screens hard. It never sends anything, so no word here may promise that. */
export const talking = {
  talking: {
    open: 'Talk to Anvaya',
    title: 'Talk to Anvaya',
    first: 'Press the button and tell me what you want.',
    forExample: 'For example:',
    examples: [
      'Are there new messages?',
      'Play something new',
      'I want to ask somebody something',
      'I want to write to somebody',
    ],
    /** Beside the button, always. It says whose machine listens. */
    about: byPeople('This is a computer. Sarvam, an AI company, writes down what you say.'),
    press: 'Press and talk',
    greeting: 'Press to talk now',
    listening: 'Now talk',
    listeningNote: 'Press again when you have said it.',
    stop: 'I have said it',
    thinking: 'One moment…',
    or: 'Not right? Press the button and say it again.',
    person: { letter: say('A message for {name}?'), question: say('A question for {name}?') },
    go: { letter: say('Write to {name}'), question: say('Ask {name}') },
    which: 'Whom do you mean?',
    thing: {
      letter: say('A letter from {name}'),
      question: say('A question from {name}'),
      story: say('A story from {name}'),
      reply: say('A reply from {name}'),
    },
    waysTitle: 'You can also tap here:',
    ways: { news: 'What is new', ask: 'Ask a question', write: 'Write to somebody' },
    trouble: {
      offline: 'No connection. Please try again in a moment.',
      no_microphone: "We can't hear you. Allow the microphone for this page, and press again.",
      too_short: 'That was too short. Press once, talk, and press again.',
      unavailable: "I can't listen right now. Everything else in Anvaya works.",
      over: 'We stopped talking a while ago. Press the button, and we begin again.',
      said_not_them: "You said that this isn't them, so you can't send them anything private.",
      you_blocked_them: 'You have blocked them, so you can’t send them anything.',
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<HelperTrouble, string>,
    off: "I can't listen right now. Everything else in Anvaya works.",
    /** Above the question whether AI may. */
    mayWe: byPeople('For this, AI has to write down what you say. So we ask you first.'),
    withYes: byPeople('With a yes, you can also talk to Anvaya.'),
  },
}
