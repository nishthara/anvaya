import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { relativeIn, updateProfile } from '../support/circles'
import type { Someone } from '../support/circles'
import { deleteMedia, sends } from '../support/media'
import { must } from '../support/people'
import {
  admin,
  BAD,
  badPicture,
  casesOf,
  decide,
  dispute,
  lookAt,
  NOT_FOUND,
  onlyCase,
  report,
  safeFamily,
  shutDown,
  takeBackReport,
} from '../support/safety'
import type { SafeFamily } from '../support/safety'

/** SPEC 22.8: a case about a name stays while others read that name, whatever goes from beside it. */
vi.setConfig({ testTimeout: 60_000 })
const HOME = { language: 'en-IN', city: null, timeZone: null } as const
const NAME = 'I will find you'
const city = { name: 'Pune', country: 'IN' }
let family: SafeFamily
let [suresh, kavya, lakshmi]: Someone[] = []
beforeEach(async () => {
  family = await safeFamily()
  suresh = await relativeIn(family.world, family.circle, 'Suresh')
  kavya = await relativeIn(family.world, family.circle, 'Kavya')
  lakshmi = await admin(family.world)
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const settle = async () => {
  await family.world.settle()
  await family.world.tick()
}
const the = (one: Someone | undefined): Someone => {
  if (!one) throw new Error('Nobody')
  return one
}
const what = () => ({ kind: 'person', id: family.arjun.id }) as const
const cases = () => casesOf(the(lakshmi).call)
const only = () => onlyCase(the(lakshmi).call)
const says = async (one: Someone | undefined, category: Parameters<typeof report>[2]) => {
  const said = must(await report(the(one).call, what(), category))
  await settle()
  return said.id
}
const decides = async (decision: 'open' | 'closed') => {
  must(await decide(the(lakshmi).call, (await only()).id, decision))
  await settle()
}
const changes = async (to: object) => {
  must(await updateProfile(family.arjun.call, { ...HOME, name: NAME, ...to }))
  await settle()
}
const reads = async () => {
  const { members } = must(await family.meera.call('seeCircle', { circleId: family.circle.id }))
  return members.find((one) => one.id === family.arjun.id)?.name
}

/** What is beside the name at first, and how it goes. */
const WAYS: Record<string, () => Promise<() => Promise<unknown>>> = {
  'a picture that is deleted': async () => {
    const pictureId = await sends(family.world, family.arjun.call, badPicture('the garden'), {
      contentType: 'image/jpeg',
    })
    await changes({ pictureId })
    return async () => {
      must(await deleteMedia(family.arjun.call, pictureId))
      await settle()
    }
  },
  'a picture that is taken off the profile': async () => {
    const pictureId = await sends(family.world, family.arjun.call, badPicture('the garden'), {
      contentType: 'image/jpeg',
    })
    await changes({ pictureId })
    return () => changes({})
  },
  'a city': async () => {
    await changes({ city })
    return () => changes({})
  },
  'a city, while a newer name is held': async () => {
    await changes({ city })
    return () => changes({ name: `Something ${BAD}` })
  },
}

describe.each(Object.keys(WAYS))('beside a name: %s', (way) => {
  let goes: () => Promise<unknown>
  beforeEach(async () => {
    goes = (await WAYS[way]?.()) ?? (() => Promise.reject(new Error('No such way')))
  })

  it('the case stays, and an admin reads and answers it', async () => {
    await says(suresh, 'threats')
    const before = await only()
    await goes()
    expect(await only()).toEqual({ ...before, version: before.version + 1, othersCanSee: true })
    expect(must(await lookAt(the(lakshmi).call, before.id)).words).toContain(NAME)
    must(await decide(the(lakshmi).call, before.id, 'closed'))
    await settle()
    expect([await reads(), await cases()]).toEqual(['?', []])
  })

  it('an account can be closed for it all the same', async () => {
    await says(suresh, 'threats')
    await goes()
    must(await shutDown(the(lakshmi).call, (await only()).id, 'account', 'now'))
  })

  it('reporting it once more changes nothing', async () => {
    const first = await says(suresh, 'threats')
    const { id } = await only()
    await goes()
    expect(await says(suresh, 'threats')).toBe(first)
    expect((await only()).id).toBe(id)
  })

  it('a report that is taken back afterwards ends it', async () => {
    const mine = await says(suresh, 'threats')
    await goes()
    must(await takeBackReport(the(suresh).call, mine))
    await settle()
    expect(await cases()).toEqual([])
  })

  it('once an admin has left open what is left, that holds', async () => {
    await goes()
    await says(suresh, 'threats')
    await decides('open')
    await says(kavya, 'threats')
    expect([await reads(), await cases()]).toEqual([NAME, []])
  })
})

it.each(['a picture that is deleted', 'a city'])('a no about a name after %s can be asked about', async (way) => {
  const goes = await WAYS[way]?.()
  await goes?.()
  await says(suresh, 'threats')
  await decides('closed')
  must(await dispute(family.arjun.call, what()))
  await settle()
  expect(await only()).toMatchObject({ mayDecide: true, decision: 'waiting' })
  await decides('open')
  expect([await reads(), await cases()]).toEqual([NAME, []])
})

it.each(['a picture that is deleted', 'a city'])(
  'two people close a name, one before %s and one after',
  async (way) => {
    const goes = await WAYS[way]?.()
    await says(suresh, 'threats')
    const { id } = await only()
    await goes?.()
    await says(kavya, 'violence')
    expect(await only()).toMatchObject({ id, about: 'threats', othersCanSee: false })
    expect(await reads()).toBe('?')
  },
)

it('another name ends the case, whatever else goes with it', async () => {
  await changes({ city })
  await says(suresh, 'threats')
  const { id } = await only()
  await changes({ name: 'Arjun' })
  expect(await cases()).toEqual([])
  expect(await lookAt(the(lakshmi).call, id)).toEqual(NOT_FOUND)
})

it('what was said after an admin left a name open waits, also once all is as they saw it', async () => {
  await changes({})
  await says(suresh, 'threats')
  await decides('open')
  await changes({ city })
  await says(kavya, 'violence')
  await changes({})
  expect(await only()).toMatchObject({ decision: 'waiting', othersCanSee: true })
  await decides('open')
  expect([await reads(), await cases()]).toEqual([NAME, []])
})
