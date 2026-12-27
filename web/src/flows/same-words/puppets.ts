import { byPeople, say } from '../say'

/** The puppets that AI makes from a story. */
export const puppets = {
  puppets: {
    title: 'A puppet show for this story',
    byAi: byPeople(
      say(
        "AI made it from {name}'s words. It is an early version and can be wrong. Nobody else sees it before you say yes.",
      ),
    ),
    takeOut: 'Take this scene out',
    putBack: 'Put it back',
    yes: 'Yes, show it with the story',
    no: 'No show for this story',
    shown: 'The puppets are there now, while the story plays.',
    turnOff: 'Turn the puppets off',
    again: 'Show the puppets again',
    early: 'Made by AI, an early version',
    /** For whoever told the story. */
    end: {
      open: 'Turn the puppets off for good',
      title: 'Turn the puppets off for good?',
      text: 'Nobody can turn them on again, not even you.',
      yes: 'Yes, turn them off',
      no: 'No, leave them',
    },
    trouble: {
      offline: 'No connection. Please try again once you are online.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "That isn't possible here any more.",
      failed: "That didn't work. Please try again in a moment.",
    },
    forShelf: byPeople(
      say('There is a puppet show for this story. Look at it first, and then {child} can see it too.'),
    ),
  },
}
