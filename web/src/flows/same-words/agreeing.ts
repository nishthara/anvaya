import type { Stopped } from '../waiting'
import { byPeople, say } from '../say'

export const agreeing = {
  ask: {
    agree: byPeople('I agree. Send it'),
    checkFirst: byPeople(
      'Before your family sees or hears anything you share, an AI checks it for harmful things. This happens even if you say no to AI for everything else. Then a recording is written down only for this check, and the words are thrown away.',
    ),
    trouble: {
      kept_back: byPeople(
        'Your child is no longer shown in that circle, so this question stays yours alone. Please ask it anew.',
      ),
      child_not_allowed: byPeople('Not everybody who decides for this child has said yes yet.'),
      without_children: byPeople('This is a circle without children.'),
    },
  },
  sent: {
    once: byPeople('It works once, for a week. Whoever has it can answer, so send it only to them.'),
    check: byPeople({
      checking: 'It is being checked. The link works as soon as that is done.',
      waiting: "We can't check it right now. The link works as soon as we could.",
      held: "This stays with you. We weren't sure that it is safe to share, so the link won't work.",
      disputed: "A person will look at it. Until then the link won't work.",
      too_long: 'It is kept, but too long to share.',
    }),
  },
  listen: {
    confirm: byPeople({
      title: say("Is this {name}'s voice?"),
      text: 'Only you can hear this story now. If you say yes, everybody in the circle can.',
      yes: say("Yes, that's {name}'s voice"),
      /** For an answer that was typed, so there is no voice to hear. */
      typed: { title: say('Did {name} write this?'), yes: say('Yes, {name} wrote this') },
      saving: 'One moment…',
      done: 'Everybody in the circle can hear this story.',
    }),
  },
  answer: {
    /** Decided by the owner on 26 December 2026, for whoever has no account. Others read `ask.checkFirst`. */
    checkFirst: byPeople(
      'Before your family hears it, an AI checks it for harm. For that your words are written down, even if you say no to AI, and then thrown away.',
    ),
    ai: byPeople('May Anvaya write this down and translate it?'),
    aiNote: byPeople('It is done by AI. If you say no, your family still hears you.'),
    yes: byPeople('Yes'),
    no: byPeople('No'),
    chooseFirst: byPeople('Please choose yes or no first.'),
    beingChecked: byPeople({
      title: 'Not just yet',
      text: 'The question is being checked once more. It comes by itself in a moment.',
    }),
  },
  invite: {
    once: byPeople('It works for one person. Whoever has it can join, so send it only to them.'),
  },
  tell: {
    aiKnown: byPeople('What you said about AI before counts here too.'),
    trouble: {
      being_checked: byPeople('What you told before is still being checked. You can send this after that.'),
    },
    check: byPeople({
      checking: 'It is being checked. They can hear it as soon as that is done.',
      waiting: "We can't check it right now. They can hear it as soon as we could.",
      held: "This stays with you. We weren't sure that it is safe to share.",
      disputed: 'A person will look at it. Until then it stays with you.',
      too_long: "Your story is safe with us. It is longer than we can share for now, so your family can't hear it yet.",
    }),
  },
  calm: byPeople({
    title: 'It opens soon',
    opens: say('Opens at {time}'),
    opensIn: say('Opens at {time} in {circle}'),
    until: 'Nobody else sees it before then.',
    stop: 'Stop it',
    stopping: 'One moment…',
    tooLate: 'It has opened already.',
    stopped: {
      unseen: 'Stopped. Nobody saw it.',
      taken_back: 'Taken back.',
      gone: "It isn't here any more.",
    } satisfies Record<Stopped, string>,
    stoppedIn: {
      unseen: say('Stopped in {circle}. Nobody there saw it.'),
      taken_back: say('Taken back from {circle}.'),
      gone: say('It is gone for everybody in {circle}.'),
    } satisfies Record<Stopped, unknown>,
    link: say('It opens at {time}. Send the link after that.'),
    anew: 'If you save, it waits anew before it opens.',
    share: {
      title: say('Share this with {circle}?'),
      people: say('{names} will see it.'),
      /** Those without an account. */
      notYet: say('Not yet in Anvaya, and will see it once they join: {names}.'),
      nobody: 'Nobody else is in it yet. Whoever joins sees it.',
      child: 'It is about a child.',
      later: say('It opens at {time}, and until then you can stop it.'),
      now: 'It opens at once.',
      remember: 'Whoever has seen it can remember it or take a picture of it.',
      yes: 'Yes, share it',
      no: 'Not now',
    },
    takeOut: {
      title: say('Take it back from {circle}?'),
      text: 'It goes for everybody there. What somebody has seen, they have seen.',
      yes: 'Yes, take it back',
      no: 'No, leave it',
    },
    gone: { title: "This isn't here any more", text: 'That can happen. There is nothing you need to do.' },
  }),
  me: {
    /** Instead of the first three of `check`, but only while they have a picture. What was taken away is gone at once. */
    checkWithPicture: byPeople({
      checking: 'Your name, city and picture are being checked. Until then, others see the ones from before.',
      waiting: "We can't check your name, city and picture right now. Until we could, others see the ones from before.",
      held: "Others go on seeing your name, city and picture from before. We weren't sure that the new ones are safe to show.",
    }),
    check: byPeople({
      checking: 'Your name and city are being checked. Until then, others see the ones from before.',
      waiting: "We can't check your name and city right now. Until we could, others see the ones from before.",
      held: "Others go on seeing your name and city from before. We weren't sure that the new ones are safe to show.",
      disputed: 'A person will look at the new ones. Until then, others see the ones from before.',
      too_long: 'That is too long to show.',
    }),
    ai: byPeople('May AI write down and translate what you say?'),
    aiNote: byPeople('You can change this at any time. Your family hears you either way.'),
    aiSince: byPeople({ yes: say('You said yes on: {day}'), no: say('You said no on: {day}') }),
    aiSure: byPeople({
      title: 'Stop AI, and delete what it made?',
      goes: 'What AI made of what you said goes at once: the written words, the translations and the puppet shows.',
      stays: 'Your recordings stay.',
      yes: 'Yes, stop and delete it',
      no: 'No, leave it as it is',
    }),
  },
  thing: {
    /** A memory of somebody else's in which they find nothing. The same words, whatever the reason. */
    nothingForYou: byPeople('There is nothing here for you to open yet.'),
  },
  post: {
    mayWe: byPeople('May AI read and hear what you share, to write it down? You can take this back at any time.'),
    yes: byPeople('Yes, it may'),
    now: {
      note: byPeople('It is there as soon as it is checked.'),
    },
    /** Instead of the note of `now`. */
    nowForChild: byPeople('It opens in ten minutes.'),
    agree: byPeople('I agree. Share it'),
    /** Nobody else gets it. Beside the circles, `memory.forYou` says what that means. */
    onlyMe: byPeople({
      name: 'Only me',
      /** From their own timeline, and the title of the page while it is chosen. */
      open: 'Keep something for myself',
      /** Instead of those in `post.trouble`, which speak of sharing. */
      signed_out: 'You were signed out. Sign in, and it is kept, only for you. Everything is still here.',
      not_found:
        "This can't be kept as it is. It may have been kept before and deleted since. Everything is still here.",
    }),
    trouble: {
      child_not_allowed: byPeople('Not everybody who decides for this child has said yes yet.'),
      without_children: byPeople('One of these is a circle without children.'),
    },
    shared: {
      title: {
        held: byPeople('Only you see it for now'),
      },
    },
  },
  mine: {
    trouble: {
      look_again: byPeople('Something has changed. Please look once more.'),
      check_needed: byPeople('Share something new once, and agree there first. Then you can change this.'),
      child_not_allowed: byPeople('That child may not be seen everywhere this is shared yet.'),
    },
    translation: {
      not_allowed: byPeople("Whoever wrote it doesn't want AI to read it."),
    },
  },
  time: {
    /** On each card. Beside `shared`, `left` is for something in circles that they aren't in any more. */
    who: byPeople({
      only_me: 'Only you have this',
      not_yet: 'Nobody else sees it yet',
      shared: say('In {names}'),
      left: 'Shared with others',
    }),
    /** The list of what somebody shares with nobody. */
    onlyMine: byPeople({
      open: 'Only what nobody else sees',
      text: 'These posts and memories are shared with nobody.',
      none: 'There is nothing yet that only you have.',
    }),
  },
  memory: {
    forYou: byPeople('Only you will have it. If you want to share it later, you first see who would get it.'),
  },
}
