import { expect, it } from 'vitest'
import { sendReply, under } from '../support/replies'
import { realDatabase } from './support/database'
import { everyPair, meetings } from './support/meetings'
import { TOLD } from './support/writes'
import type { Family, Write } from './support/writes'

const database = realDatabase()
const { meetOne, meetWith, meetClosing } = meetings(database)

/** With what is said in a conversation, a reply has only people and their places in common, and both only share those. */
const PAIRS = everyPair('replyToPost').filter(([, other]) => !TOLD.includes(other))
it.each(PAIRS)('%s and %s never wait for each other', async (one, other) => {
  expect(await meetOne(one, other)).toEqual([])
})
it.each(['deleteMemory', 'shareMemory', 'changeMemory', 'createMemory', 'leaveCircle', 'closeCircle'])(
  'replyToMemory and %s never wait for each other',
  async (other) => {
    expect(await meetOne('replyToMemory', other)).toEqual([])
    expect(await meetOne(other, 'replyToMemory')).toEqual([])
  },
)

/** Of Meera's, under what Ravi shared for his child, so it waits. */
const forAChild: Write = ({ meera, circle, postId }) =>
  sendReply(meera.call, circle, under('post', postId), { text: 'Well done' })
it.each(['deletePost', 'removeChild', 'keepChildOut', 'changePostForChild', 'closeCircle', 'stepBack'])(
  'nor do a reply to something for a child and %s',
  async (other) => {
    expect(await meetWith(forAChild, other, () => Promise.resolve())).toEqual([])
  },
)

const lovely = { text: 'Lovely' }
it.each<[string, Write]>([
  [
    'whoever replies',
    ({ ravi, circle, meerasPostId }) => sendReply(ravi.call, circle, under('post', meerasPostId), lovely),
  ],
  [
    'whoever shared the post',
    ({ meera, circle, postId }) => sendReply(meera.call, circle, under('post', postId), lovely),
  ],
])('nor does an account that closes, of %s', async (_who, says) => {
  expect(await meetClosing(says)).toEqual([])
})

/** The same post stands in Ravi's memory. Meera sees there that something is for his child. */
const underTheMemory: Write = ({ meera, circle, memoryId }) =>
  sendReply(meera.call, circle, under('memory', memoryId), { text: 'How she walks' })
const holdsIt = ({ memoryId, postId }: Family) =>
  database().pool.query('insert into memory_thing (memory_id, place, post_id) values ($1, 0, $2)', [memoryId, postId])
it.each(['deletePost', 'removeChild', 'keepChildOut', 'changePostForChild', 'deleteMemory', 'closeCircle', 'stepBack'])(
  'nor do a reply to a memory with something for a child in it and %s',
  async (other) => {
    expect(await meetWith(underTheMemory, other, holdsIt)).toEqual([])
  },
)
it('nor does the account of the child’s parent that closes', async () => {
  expect(await meetClosing(underTheMemory, holdsIt)).toEqual([])
})
