import { expect, it } from 'vitest'
import { goneFrom } from '../../web-grey/src/as-opened'
import type { AtHome } from '../../web-grey/src/as-opened'
import { whatsNew } from '../../web/src/flows/whats-new'

const story = { turnId: 'story', kind: 'story', arrivedAt: '2026-12-27T01:00:00.000Z' }
const post = { id: 'post', isNew: true, post: {}, letter: null, memory: null, arrivedAt: '2026-12-27T02:00:00.000Z' }
const older = { ...post, id: 'older', arrivedAt: '2026-12-01T00:00:00.000Z' }
const shown = (news: unknown[], timeline: unknown): AtHome =>
  ({
    home: {
      circles: [],
      envelopes: [],
      whatsNew: whatsNew({ circles: [], news: { items: news, next: null }, timeline } as never),
    },
    people: [],
  }) as never
const list = (items: unknown[], next: string | null) => ({ ok: true, data: { items, next } })

it.each([
  ['there is more than one answer holds', list([older], 'more')],
  ['nobody could say what was shared', { ok: false, error: 'offline' }],
])('what was taken away is not shown any more, also when %s', (_, timeline) => {
  const before = shown([story], list([post, older], 'more')).home.whatsNew.all
  const gone = goneFrom(shown([], timeline))
  const still = before.filter((one) => !gone.thing(one)).map(({ key }) => key)
  expect(still).not.toContain('story')
  expect(still).not.toContain('post')
})
