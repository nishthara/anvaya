import { beforeEach, expect, it, vi } from 'vitest'
import { drops, watches } from '../support/calm'
import { seeEnvelopes, seeLetter, sendLetter } from '../support/letters'
import type { SendAs } from '../support/letters'
import { sends } from '../support/media'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { badPicture } from '../support/safety'
import { childAtHome, herPicture, letItBack, seeTakenDown, takeDown } from '../support/taken-down'
import type { MaybeDown, What } from '../support/taken-down'

/** SPEC 30.16: a letter to everybody in a circle brings nothing back there. One to somebody alone is between those two. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
const settles = async () => {
  await family.world.settle()
  await family.world.tick()
  await family.world.settle()
}
async function writes(to: 'everyone' | { personId: string }, sendAs: SendAs = 'now', seen = 'the garden') {
  const { world, arjun, circle } = family
  const picture = await sends(world, arjun.call, badPicture(seen), { contentType: 'image/jpeg' })
  const { id } = must(await sendLetter(arjun.call, circle, { to, text: 'Look', mediaIds: [picture], sendAs }))
  await settles()
  return id
}
const reads = async (id: string) => (await seeLetter(family.appa.call, id)).ok
const linesOf = async (id: string) =>
  ((must(await seeLetter(family.arjun.call, id)) as MaybeDown).takenDown ?? []).map((line) => ({ ...line, id: '' }))
const takesOut: [string, (what: What) => Promise<unknown>][] = [
  ['a parent', async (what) => must(await takeDown(family.meera.call, family.circle, what))],
  [
    'whoever runs the circle',
    async ({ id: postId }) => must(await family.meera.call('takeOutPost', { circleId: family.circle.id, postId })),
  ],
]

it.each(takesOut)(
  'by %s: one that came before goes from open screens too, and its sender reads why',
  async (_who, out) => {
    const post = await herPicture(family)
    const letter = await writes('everyone')
    const other = await writes('everyone', 'now', 'the rain')
    expect(await reads(letter)).toBe(true)
    const hears = await watches(family.appa.call)
    await out(post)
    expect(drops(await hears(), letter)).toBe(true)
    expect([await reads(letter), await reads(other)]).toEqual([false, true])
    expect(await linesOf(letter)).toEqual([
      { id: '', circleId: family.circle.id, mayReturn: false, hasAsked: false, admins: 'not_asked' },
    ])
    expect(await linesOf(other)).toEqual([])
  },
)

it('nobody hears that one is on its way, and a yes brings none by itself', async () => {
  const post = await herPicture(family)
  const before = await writes('everyone')
  must(await takeDown(family.meera.call, family.circle, post))
  const now = await writes('everyone')
  const slow = await writes('everyone', { at: new Date(Date.now() + 86_400_000).toISOString() })
  expect(must(await seeEnvelopes(family.appa.call)).items).toEqual([])
  const [line] = must(await seeTakenDown(family.meera.call)).items
  must(await letItBack(family.meera.call, line?.id ?? ''))
  await settles()
  for (const id of [before, now, slow]) expect(await reads(id)).toBe(false)
  expect(must(await seeEnvelopes(family.appa.call)).items).toEqual([])
  // Written once more after the yes, it arrives.
  expect(await reads(await writes('everyone'))).toBe(true)
})

it('one to somebody alone arrives', async () => {
  must(await takeDown(family.meera.call, family.circle, await herPicture(family)))
  expect(await reads(await writes({ personId: family.appa.id }))).toBe(true)
})
