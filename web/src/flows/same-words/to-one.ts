import { byPeople, say } from '../say'

/** A letter to one person. None of it is about children. */
export const toOne = {
  toOne: {
    title: 'Who gets it?',
    everybody: 'Everybody',
    one: 'One person',
    whom: 'Choose who',
    only: byPeople(say('Only {name} can open it. Nobody else learns of it.')),
    /** Whoever runs the circle reads one of these for each person who hasn't joined. The others read `notJoined`. */
    notJoined: say("{name} hasn't joined yet, and can't open letters."),
    askInstead: say(
      "{name} hasn't joined yet, and can't open letters. You can ask {name} something with a private link.",
    ),
    inviteFirst: say("{name} hasn't joined yet, and can't open letters. Invite {name} first."),
    ask: say('Ask {name} something'),
    invite: say('Invite {name}'),
    write: say('Write a letter to {name}'),
    send: say('Send it to {name}'),
    onItsWay: say('On its way to {name}'),
    has: say('{name} has it'),
    waits: byPeople(say("{name} gets it once you have said that it's really them.")),
    notAnswered: "That didn't work. Please try again in a moment.",
    saidNo: byPeople(say("You said that this isn't {name}, so nothing private can go there.")),
    /** After that, when they said it just now. */
    itIs: byPeople(say('Yes, it is {name}')),
    blocked: byPeople(
      say('You have blocked {name}, so nothing goes there. Unblock {name} first if you want to write.'),
    ),
  },
}
