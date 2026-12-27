import { say } from '../../../web/src/flows/say'

/** All that is new in one list, and letters to one person. */
export const news = {
  everythingNew: {
    /** From home, when it doesn't show everything. */
    open: 'See everything new',
    title: 'Everything new',
  },
  toOne: {
    /** On the card of a letter to one person, for whoever sent it. Its reader sees "Only for you". */
    onlyFor: say('Only for {name}'),
  },
}
