import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WAIT, waitIsOver } from '../support/calm'
import { membersOf, setRole, updateProfile } from '../support/circles'
import type { Someone } from '../support/circles'
import { hoursPass } from '../support/events'
import { writeTo } from '../support/letters'
import { seeMedia, sends } from '../support/media'
import { createMemory } from '../support/memories'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { readsUnder, seeReplies, sendReply, speaks, under } from '../support/replies'
import { badPicture, decide, onlyCase, twoAdmins } from '../support/safety'
import { askAdmins, childAtHome, letItBack, seeTakenDown, takeDown } from '../support/taken-down'
import { deletePost, joins, writes } from '../support/timelines'

/** SPEC 31.8: a yes is about one reply. What else has the same recording or photo waits for a yes of its own. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/** Arjun and Meera run the family's circle, where Raman is too. */
let family: TwoCircles
beforeEach(async () => {
  family = await childAtHome()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

async function garden() {
  const { world, arjun, circle } = family
  const id = await writes(arjun.call, 'The garden', [circle])
  await world.settle()
  return under('post', id)
}
type Under = Awaited<ReturnType<typeof garden>>
/** What is the same each time, sent anew, and what comes with it. */
let sent: 'recording' | 'photo' = 'recording'
const shows = (seen: string) => sends(family.world, family.appa.call, badPicture(seen), { contentType: 'image/jpeg' })
/** The same recording each time, or the same photo beside another one. */
async function plays(to: Under, text: string) {
  const { world, appa, circle } = family
  const files = sent === 'photo' ? [await shows('the tree'), await shows(text)] : [await speaks(world, appa)]
  const [recordingId = null] = sent === 'photo' ? [] : files
  const mediaIds = sent === 'photo' ? files : []
  const { id } = must(await sendReply(appa.call, circle, to, { text, recordingId, mediaIds }))
  await world.settle()
  return { id, files }
}
const linesOf = async (to: Under) =>
  must(await seeReplies(family.appa.call, family.circle, to)).items.map(({ takenDown }) => takenDown ?? [])

const TAKES: Record<string, (id: string) => Promise<unknown>> = {
  'whoever runs the circle': async (id) =>
    must(await family.arjun.call('takeOutPost', { circleId: family.circle.id, postId: id })),
  'a parent': async (id) => must(await takeDown(family.meera.call, family.circle, { kind: 'post', id })),
}

it('whoever took one out reads only of what they could find there themselves, once it is open to others', async () => {
  const { world, arjun, meera, appa, suresh, circle, cousins, child } = family
  // Suresh runs the other circle with Meera, and sees nothing of the child.
  must(await setRole(meera.call, cousins, suresh.id, 'core'))
  await joins(world, cousins, appa)
  await hoursPass(world.db, 1, ['circle_member'])
  const at = under('post', await writes(meera.call, 'The garden', [cousins]))
  const hers = await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id })
  const things = [{ kind: 'post', id: hers }]
  const spring = under(
    'memory',
    must(await createMemory(meera.call, { title: 'Spring', circleIds: [cousins.id], things })).id,
  )
  await world.settle()
  const says = async (to: Under, text: string) => {
    const said = must(await sendReply(appa.call, cousins, to, { text, recordingId: await speaks(world, appa) }))
    await world.settle()
    return said.id
  }
  const takeOut = async (who: Someone, id: string) =>
    must(await who.call('takeOutPost', { circleId: cousins.id, postId: id }))
  const backFor = async (who: Someone) => {
    const [first] = must(await seeTakenDown(who.call)).items
    must(await letItBack(who.call, first?.id ?? ''))
    return must(await seeTakenDown(who.call)).items.length
  }
  const first = await says(at, 'Listen')
  await takeOut(suresh, first)
  await says(spring, 'How she walks')
  expect(await backFor(suresh)).toBe(0)
  expect(await readsUnder(arjun, cousins, spring)).toEqual([])
  expect(must(await seeReplies(appa.call, cousins, spring)).items[0]?.takenDown).toHaveLength(1)

  // For Meera's child it waits, and nobody hears of it before that.
  world.change({ shareWaitMinutes: WAIT })
  await takeOut(meera, first)
  const runs = await says(spring, 'And runs')
  expect(await backFor(meera)).toBe(0)
  await waitIsOver(world)
  const list = async () => must(await seeTakenDown(meera.call)).items
  expect(await list()).toHaveLength(1)
  expect(await readsUnder(arjun, cousins, spring)).toEqual([])
  must(await deletePost(appa.call, runs))
  expect(await list()).toEqual([])
})

it('a photo that is let back can be chosen as the picture beside the name again, whatever else waits for a yes', async () => {
  const { world, meera, appa, circle } = family
  const here = await garden()
  const photo = () => sends(world, appa.call, badPicture('the tree'), { contentType: 'image/jpeg' })
  const both = { mediaIds: [await photo(), await speaks(world, appa)] }
  const id = await writes(appa.call, 'The tree', [circle], both)
  await world.settle()
  must(await takeDown(meera.call, circle, { kind: 'post', id }))
  await plays(here, 'Listen')
  const face = async () => {
    const pictureId = await photo()
    must(await updateProfile(appa.call, { name: 'Raman', language: 'en-IN', city: null, timeZone: null, pictureId }))
    await world.settle()
    return (await membersOf(meera.call, circle)).find((one) => one.id === appa.id)?.pictureId === pictureId
  }
  expect(await face()).toBe(false)
  must(await letItBack(meera.call, must(await seeTakenDown(meera.call)).items[0]?.id ?? ''))
  expect(await readsUnder(meera, circle, here)).toEqual([])
  expect(await face()).toBe(true)
})

it('the list has a reply in it once it is open to others, for as long as it is there', async () => {
  const { world, meera, appa, circle, child } = family
  const here = await garden()
  const hers = under('post', await writes(meera.call, 'Her first steps', [circle], { forChildId: child.id }))
  await world.settle()
  const first = await plays(here, 'Listen')
  must(await meera.call('takeOutPost', { circleId: circle.id, postId: first.id }))
  world.change({ shareWaitMinutes: WAIT })
  const next = await plays(hers, 'How she walks')
  const list = async () => must(await seeTakenDown(meera.call)).items
  must(await letItBack(meera.call, (await list())[0]?.id ?? ''))
  expect(await list()).toEqual([])
  must(await deletePost(appa.call, next.id))
  await waitIsOver(world)
  expect(await list()).toEqual([])
})

it('under a letter to one person it waits for a yes too, and whoever runs the circle reads nothing of that', async () => {
  const { world, arjun, meera, appa, circle } = family
  const here = await garden()
  const letter = under('letter', must(await writeTo(arjun.call, circle, appa, 'The garden')).id)
  await world.settle()
  await world.tick()
  sent = 'recording'
  const first = await plays(here, 'Listen')
  must(await takeDown(meera.call, circle, { kind: 'post', id: first.id }))
  await plays(letter, 'And this too')
  const list = async () => must(await seeTakenDown(meera.call)).items
  must(await letItBack(meera.call, (await list())[0]?.id ?? ''))
  expect([await readsUnder(meera, circle, here), await list()]).toEqual([['Listen'], []])
  expect([await readsUnder(arjun, circle, letter), (await linesOf(letter))[0]?.length]).toEqual([[], 1])
  // An admin's yes to it is about that one.
  const { first: admin } = await twoAdmins(world)
  must(await askAdmins(appa.call, (await linesOf(letter))[0]?.[0]?.id ?? ''))
  must(await decide(admin.call, (await onlyCase(admin.call)).id, 'open'))
  expect(await readsUnder(arjun, circle, letter)).toEqual(['And this too'])
})

const EACH = Object.keys(TAKES).flatMap((who) => [[who, 'recording'] as const, [who, 'photo'] as const])
describe.each(EACH)('taken out by %s, with a %s', (who, what) => {
  beforeEach(() => {
    sent = what
  })
  const tookIt = () => (who === 'a parent' ? family.meera : family.arjun)
  /** One was there before, and one was sent since. */
  async function taken() {
    const { world, meera, circle } = family
    const [here, there] = [await garden(), await garden()]
    const first = await plays(here, 'Listen')
    await plays(there, 'The old one')
    await hoursPass(world.db, 1, ['post', 'safety_check'])
    await TAKES[who]?.(first.id)
    const since = await plays(there, 'And this too')
    expect(await readsUnder(meera, circle, there)).toEqual([])
    return { here, there, first, since }
  }

  it('one reply is let back by one yes, and the next by the next', async () => {
    const { arjun, meera, appa, circle } = family
    const { here, there, first, since } = await taken()
    const list = async () => must(await seeTakenDown(tookIt().call)).items
    must(await letItBack(tookIt().call, (await list())[0]?.id ?? ''))
    for (const one of [arjun, meera]) {
      expect(await readsUnder(one, circle, here)).toEqual(['Listen'])
      expect(await readsUnder(one, circle, there)).toEqual(['The old one'])
      for (const file of first.files) expect((await seeMedia(one.call, file)).ok).toBe(true)
      for (const file of since.files) expect((await seeMedia(one.call, file)).ok).toBe(false)
    }
    // Its writer reads it at that one alone, and can ask about it.
    expect([await linesOf(here), await linesOf(there)]).toEqual([
      [[]],
      [[], [expect.objectContaining({ circleId: circle.id, hasAsked: false, admins: 'not_asked' })]],
    ])
    const [next, ...others] = await list()
    expect([next, others]).toMatchObject([{ kind: 'post', isReply: true, author: { personId: appa.id } }, []])
    must(await letItBack(tookIt().call, next?.id ?? ''))
    expect(await readsUnder(meera, circle, there)).toEqual(['The old one', 'And this too'])
    expect(await readsUnder(meera, circle, here)).toEqual(['Listen'])
    expect([await list(), await linesOf(there)]).toEqual([[], [[], []]])
  })

  it('the admins’ yes is about the one that they saw', async () => {
    const { world, appa, meera, circle } = family
    const { first: admin } = await twoAdmins(world)
    const { here, there } = await taken()
    must(await askAdmins(appa.call, (await linesOf(here))[0]?.[0]?.id ?? ''))
    must(await decide(admin.call, (await onlyCase(admin.call)).id, 'open'))
    expect(await readsUnder(meera, circle, here)).toEqual(['Listen'])
    expect(await readsUnder(meera, circle, there)).toEqual(['The old one'])
    // It can be asked about too.
    must(await askAdmins(appa.call, (await linesOf(there))[1]?.[0]?.id ?? ''))
    must(await decide(admin.call, (await onlyCase(admin.call)).id, 'open'))
    expect(await readsUnder(meera, circle, there)).toEqual(['The old one', 'And this too'])
  })
})
