import type { PageTrouble } from '../page'
import { say } from '../say'

/** For whoever asked somebody who has no account. */
export const privateLink = {
  privateLink: {
    open: 'Stop the private link',
    title: 'Stop the private link?',
    text: say("Whoever has it can't open it any more. You can ask {name} again."),
    yes: 'Yes, stop it',
    no: 'No, leave it',
    done: 'Done. The link no longer works.',
    trouble: {
      offline: 'No connection. Please try again once you are online.',
      signed_out: 'You were signed out. Please load this page again.',
      not_found: "That isn't possible here any more.",
      failed: "That didn't work. Please try again in a moment.",
    } satisfies Record<PageTrouble, string>,
  },
}
