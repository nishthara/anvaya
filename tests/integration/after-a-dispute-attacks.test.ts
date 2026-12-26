import { beforeEach, expect, it, vi } from 'vitest'
import { newPerson } from '../support/circles'
import type { Someone } from '../support/circles'
import { sends } from '../support/media'
import { changeMemory, createMemory, put } from '../support/memories'
import { must } from '../support/people'
import {
  badPicture,
  casesOf,
  CHILD,
  decide,
  dispute,
  postOf,
  report,
  safeFamily,
  seeCase,
  startAdmin,
  takeOrder,
} from '../support/safety'
import type { SafeFamily } from '../support/safety'
import { strangersTo } from '../support/strangers'
import { changePost, sharePost, unsharePost, writes } from '../support/timelines'

/** SPEC 22.13: a yes to today's words after a no opens those, and nothing of what the no was about. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
let family: SafeFamily
let admin: Someone
beforeEach(async () => {
  family = await safeFamily({ safetyPersonDailyPaise: 1e6, safetyDailyLimitPaise: 1e7 })
  admin = await newPerson(family.world, 'Kavya')
  family.world.change({ admins: [admin.id] })
  must(await startAdmin(admin.call))
})
const settles = async () => {
  for (let once = 0; once < 3; once += 1) {
    await family.world.settle()
    await family.world.tick()
  }
  await family.world.settle()
}
const isOpen = async (id: string) =>
  (await family.world.db.query(`select 1 from safety_check where thing_id = $1 and status = 'fine'`, [id])).rows
    .length > 0
const changes = async (id: string, to: object) => {
  must(await changePost(family.arjun.call, id, to))
  await settles()
}
const answersNext = async (says: 'open' | 'closed') => {
  const [next] = await casesOf(admin.call)
  if (!next) throw new Error('Nobody is asked')
  must(await seeCase(admin.call, next.id))
  must(await decide(admin.call, next.id, says))
  await settles()
  return next.id
}
const disputes = async (id: string) => {
  must(await dispute(family.arjun.call, postOf(id)))
  await settles()
}
const picture = (what: string) =>
  sends(family.world, family.arjun.call, badPicture(what), { contentType: 'image/jpeg' })

it.each(['somebody', 'a look'] as const)(
  'the words that %s said it of stay closed when its author goes back',
  async (who) => {
    const words = who === 'a look' ? `One ${CHILD}` : 'One'
    const id = await writes(family.arjun.call, words, [family.circle])
    await settles()
    if (who === 'somebody') must(await report(family.meera.call, postOf(id), 'child_sexual'))
    await settles()
    await answersNext('closed')
    await changes(id, { text: 'Mangoes' })
    await disputes(id)
    await answersNext('open')
    expect(await isOpen(id)).toBe(true)
    await changes(id, { text: words })
    expect(await isOpen(id)).toBe(false)
    await changes(id, { text: 'Mangoes' })
    expect(await isOpen(id)).toBe(true)
  },
)

const memoryOf = (text: string, picture: string) => ({ title: 'Us', text, things: [put('media', picture)] })
const remembers = async (text: string, picture: string) => {
  const memory = { ...memoryOf(text, picture), circleIds: [family.circle.id] }
  const { id } = must(await createMemory(family.arjun.call, memory))
  await settles()
  return id
}
const changesMemory = async (id: string, text: string, picture: string) => {
  must(await changeMemory(family.arjun.call, id, memoryOf(text, picture)))
  await settles()
}

it.each(['other words', 'the same words'] as const)(
  'a picture that a no was about stays closed everywhere when it isn’t in it today, with %s',
  async (which) => {
    const today = which === 'other words' ? 'Two' : 'One'
    const [bad, good] = [await picture('flowers'), await picture('mangoes')]
    const copy = await (await strangersTo(family)).share('flowers')
    const id = await remembers('One', bad)
    must(await report(family.meera.call, { kind: 'memory', id }, 'child_sexual'))
    await settles()
    await answersNext('closed')
    expect(await isOpen(copy)).toBe(false)
    await changesMemory(id, today, good)
    must(await dispute(family.arjun.call, { kind: 'memory', id }))
    await settles()
    await answersNext('open')
    expect([await isOpen(id), await isOpen(copy)]).toEqual([true, false])
    await changesMemory(id, 'Something else', await picture('flowers'))
    expect([await isOpen(id), await isOpen(copy)]).toEqual([false, false])
  },
)

it('an order still holds after a yes to a dispute', async () => {
  const id = await writes(family.arjun.call, `One ${CHILD}`, [family.circle])
  await settles()
  await answersNext('closed')
  must(await takeOrder(admin.call, postOf(id)))
  await settles()
  await changes(id, { text: 'Mangoes' })
  await disputes(id)
  await answersNext('open')
  expect(await isOpen(id)).toBe(false)
  await changes(id, { text: 'Rain' })
  expect(await isOpen(id)).toBe(false)
})

it('words that came after the dispute are looked at, and taking it out of a circle opens nothing', async () => {
  const id = await writes(family.arjun.call, `One ${CHILD}`, [family.circle])
  await settles()
  await answersNext('closed')
  await changes(id, { text: 'Mangoes' })
  await disputes(id)
  await changes(id, { text: `Two ${CHILD}` })
  must(await unsharePost(family.arjun.call, id, family.circle))
  await settles()
  must(await sharePost(family.arjun.call, id, family.circle))
  await settles()
  expect(await isOpen(id)).toBe(false)
  await answersNext('open')
  expect(await isOpen(id)).toBe(false)
})
