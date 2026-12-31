import { z } from 'zod'
import { endpoints } from '../endpoint'
import { CircleId, MediaId, SendId } from '../ids'
import { HasReplies, Reply } from '../reply'
import { listOf, MediaIds, member, Paging, Text } from './parts'

/** With its recording, a reply holds as many files as a post. */
const MOST_FILES = 9

/** What people say under a post, a letter or a memory. Deleting one, taking it out and reporting it is the same as for a post. */
export const replies = endpoints({
  /**
   * Something for a child opens only after a while, and so does a reply of somebody who sees that it is for one: until
   * `opensAt` it can be deleted before anybody has seen it. `taken_out` while the same was taken out there. At most 50 a
   * day: `too_many_tries`.
   */
  sendReply: {
    method: 'POST',
    path: '/circles/:circleId/replies',
    summary:
      'Reply to a post, a letter or a memory, with words, a recording, photos, films or pages. Only this circle sees it',
    tag: 'Timelines',
    statuses: [201, 200],
    access: member('see_circle', 'circle'),
    input: z
      .object({
        circleId: CircleId,
        to: HasReplies,
        text: Text,
        recordingId: MediaId.nullable(),
        /** Photos, films and pages, in the order they were chosen. */
        mediaIds: MediaIds.max(MOST_FILES).optional(),
        /** The same thing sent again under the same id gives back the first, with 200. */
        sendId: SendId.optional(),
      })
      .refine(({ text, recordingId, mediaIds = [] }) => text !== null || recordingId !== null || mediaIds.length > 0),
    output: Reply,
  },
  /** The newest are on the first page, and each page has its oldest first. `not_found` when they can't see the thing there. */
  seeReplies: {
    method: 'GET',
    path: '/circles/:circleId/replies/:kind/:id',
    summary: 'See the replies to a post, a letter or a memory in one circle',
    tag: 'Timelines',
    statuses: [200],
    access: member('see_circle', 'circle'),
    input: Paging.extend({ circleId: CircleId, ...HasReplies.shape }),
    output: listOf(Reply),
  },
})
