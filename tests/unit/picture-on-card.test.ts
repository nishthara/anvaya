import { expect, it } from 'vitest'
import { pictureOnCard } from '../../web/src/flows'

const file = (id: string, kind = 'picture', status = 'ready') => ({ id, kind, status })
const post = (media: object[], more: object = {}) => ({ post: { media, ...more } }) as never

it('a card shows the first picture of a post, and how many more there are', () => {
  expect(pictureOnCard(post([file('v', 'voice'), file('a'), file('b'), file('c')]))).toEqual({ id: 'a', others: 2 })
  expect(pictureOnCard(post([file('a')], { check: { status: 'fine', help: true } }))).toEqual({ id: 'a', others: 0 })
  expect(pictureOnCard(post([file('a', 'picture', 'waiting')]))).toEqual({ id: 'a', others: 0 })
})

it.each([
  ['there is only a film or a page', post([file('f', 'video'), file('p', 'page')])],
  ['it was refused', post([file('a', 'picture', 'refused')])],
  ['it is being looked at', post([file('a')], { check: { status: 'checking', help: false } })],
  ['it is held', post([file('a')], { check: { status: 'held', help: false } })],
  ['it has not opened yet', post([file('a')], { waits: [{ circleId: 'c', opensAt: '2026-12-28T10:00:00Z' }] })],
  ['it was taken down somewhere', post([file('a')], { takenDown: [{ circleId: 'c' }] })],
  ['it is a letter', { post: null, letter: { media: [file('a')] } } as never],
])('a card keeps its words when %s', (_why, entry) => {
  expect(pictureOnCard(entry)).toBeNull()
})
