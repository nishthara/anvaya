import type { ReplyingTrouble } from '../../../web/src/flows'
import { byPeople, say } from '../../../web/src/flows/say'

/** Why it hasn't gone, where the words are those of a post. */
export type AsForAPost = 'file_refused' | 'file_too_big' | 'too_long'

const HERE = 'Everything is still here.'

/** What people say to each other under a post, a letter or a memory. */
export const replies = {
  replies: {
    reply: 'Reply',
    /** Instead, when it is shared in more than one. */
    replyIn: say('Reply in {circle}'),
    title: 'Replies',
    titleIn: say('Replies in {circle}'),
    you: 'You',
    earlier: 'See earlier replies',
    loadingEarlier: 'Looking…',
    earlierFailed: "The earlier replies didn't come. Please try again.",
    somebodyNew: 'Somebody has replied. Show it',
    /** The button of one reply, for what else can be done with it. */
    more: 'More',
    moreOf: say('More about what {name} said'),
    moreOfMine: 'More about your reply',
    delete: 'Delete it',
    sure: 'It goes for good.',
    deleted: 'Deleted.',
    trouble: {
      offline: 'No connection. Your reply is still here.',
      signed_out: 'You were signed out. Sign in, and try again.',
      failed: "That didn't work. Please try again in a moment.",
    },
    page: {
      title: 'Your reply',
      /** Never say who sees it. Under some memories not everybody there does, and whoever writes isn't told. */
      who: byPeople(say('It goes under this, in {circle}.')),
      message: 'In your reply',
      idle: 'Press and talk',
      send: 'Send it',
      sending: 'Sending… Please leave this page open.',
      see: 'See it there',
      trouble: {
        offline: `No connection. ${HERE}`,
        signed_out: `You were signed out. Sign in, and it is sent. ${HERE}`,
        check_needed: 'One thing first.',
        enough_today: `That is all you can reply in one day. Try again tomorrow. ${HERE}`,
        too_many_files: 'You have sent as much as one can in a day. Try again tomorrow, or send only words.',
        storage_full: 'There is no more room for your files. Delete one first, or send only words.',
        already_sent: 'This was sent already, as it was before you changed it.',
        not_open: "What you reply to isn't here any more, or your reply was sent and deleted since.",
        failed: `That didn't work. Please try again in a moment. ${HERE}`,
      } satisfies Record<Exclude<ReplyingTrouble, 'taken_out' | AsForAPost>, string>,
    },
  },
}
