import { say } from '../say'

/**
 * Others see the child once somebody there has said whose it is. It never says that somebody said no. What a parent
 * chooses at `first` is kept nowhere.
 */
export const whoseThere = {
  first: {
    title: say('Who looks after {name}?'),
    why: say(
      'Others in {circle} see {name} once two people have said whose child this is: both parents, or you and somebody there who knows you.',
    ),
    both: 'Another parent or guardian and I',
    alone: say('I look after {name} alone'),
    nobodyIsTold: 'Nobody is told which one you choose.',
    /** Once somebody was asked in another circle, it begins with `who`, and this is the other way. */
    withMe: say('Another parent or guardian looks after {name} with me'),
  },
  other: {
    notThere: say("They aren't in {circle}"),
    then: say('Then somebody else in {circle} can confirm it.'),
    /** Both are there, but somebody was asked before. Never say why. */
    thisTime: say('Somebody else in {circle} has to confirm it this time. Who can do it?'),
  },
  who: {
    title: say('Who in {circle} can confirm it?'),
    reads: say(
      'Choose somebody who knows you and {name}. They read the nickname {name}, and are asked whether you are a parent or guardian. Nothing else.',
    ),
    more: 'Ask somebody else too',
  },
  sure: { title: say('Ask {who}?'), yes: say('Yes, ask {who}'), no: 'No, not now' },
  asked: say('{who} has been asked. Others see {name} there after a yes. If nothing happens, we may look at it.'),
  known: say('It is confirmed. Everybody in {circle} can see {name} now.'),
  nobody_to_ask: say(
    "Nobody in {circle} can confirm it yet, so others there don't see {name}. You can invite somebody who knows you both.",
  ),
  invite: 'Invite somebody',
  from_before: say('Everybody there sees {name} already. If you like, somebody there can say that you are the parent.'),
}
