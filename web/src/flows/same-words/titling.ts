import type { Titled } from '../titling'
import { byPeople } from '../say'

/** The title of a conversation, for the two who talk. */
export const titling = {
  titling: {
    give: 'Give it a title',
    change: 'Change the title',
    label: 'Title',
    hint: byPeople('Everybody who can hear something here reads it. Leave it empty to have none.'),
    save: 'Save',
    not: 'Not now',
    /** For whoever gave it. */
    check: byPeople({
      checking: 'Your title is being checked. Until then, others see it as it was before.',
      waiting: "We can't check your title right now. Until we could, others see it as it was before.",
      held: "Others go on seeing it as it was before. We weren't sure that your title is safe to show.",
      disputed: 'A person will look at your title. Until then, others see it as it was before.',
      too_long: 'That is too long to show.',
    }),
    is: {
      working: 'Saving…',
      saved: 'Saved.',
      title: "That can't be a title. Please make it shorter.",
      look_again: 'It has another title since. Please look, and say once more what you want.',
      offline: 'No connection. Please try again once you are online.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "That isn't possible here any more.",
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<Titled['is'], string>,
  },
}
