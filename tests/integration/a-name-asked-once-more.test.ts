import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateProfile } from '../support/circles'
import { DELHI, NAME, namedFamily, NO_CITY, PUNE } from '../support/named-family'
import { must } from '../support/people'

/** SPEC 22: a yes and a no to a name, once something beside it has changed. */
vi.setConfig({ testTimeout: 60_000 })
let all: Awaited<ReturnType<typeof namedFamily>>
beforeEach(async () => {
  all = await namedFamily()
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})

describe('whoever reported a name that an admin left open', () => {
  beforeEach(async () => {
    await all.is({ city: PUNE })
    await all.says(all.suresh, 'threats')
    await all.decides('open')
  })

  it.each(['threats', 'violence', 'self_harm'] as const)(
    'is heard once more beside another city: %s',
    async (again) => {
      await all.is({ city: DELHI })
      await all.says(all.suresh, again)
      expect((await all.cases()).map(({ decision }) => decision)).toEqual(['waiting'])
      await all.says(all.kavya, 'other')
      expect(await all.reads()).toBe('?')
    },
  )

  it('is heard beside another picture', async () => {
    await all.is({ city: PUNE, pictureId: await all.picture('the river') })
    await all.says(all.suresh, 'threats')
    expect(await all.cases()).toHaveLength(1)
  })

  it('says nothing new while all is as the admin saw it', async () => {
    await all.says(all.suresh, 'threats')
    await all.says(all.kavya, 'other')
    expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
  })
})

describe('after three noes', () => {
  beforeEach(async () => {
    await all.is({ name: 'Arjun', pictureId: await all.picture('the garden') })
    await all.says(all.suresh, 'violence')
    await all.decides('closed')
    await all.asks()
    await all.decides('closed')
    await all.asks()
    await all.decides('closed')
  })

  it('its owner asks nothing more while all is the same', async () => {
    await all.asks()
    expect(await all.cases()).toEqual([])
  })

  it('and asks again beside another picture', async () => {
    await all.is({ name: 'Arjun', pictureId: await all.picture('the river') })
    expect(await all.reads()).toBe('?')
    expect((await all.check())?.answered).toBe('once')
    await all.asks()
    await all.decides('closed')
    expect((await all.check())?.answered).toBe('twice')
    await all.asks()
    expect(await all.cases()).toEqual([])
    await all.is({ name: 'Arjun', city: PUNE })
    await all.asks()
    await all.decides('open')
    expect([await all.reads(), await all.cases()]).toEqual(['Arjun', []])
  })
})

it.each(['\u2800', '\u3164', '\u034f', '\ufe0f', '\u115f', '\u180b', '\u{e0100}', '\u200d'])(
  'a sign that nobody sees makes no other name: %j',
  async (sign) => {
    await all.is({})
    await all.says(all.suresh, 'threats')
    await all.decides('closed')
    must(await updateProfile(all.arjun.call, { ...NO_CITY, name: `I will${sign} find you` }))
    await all.settle()
    expect(await all.reads()).toBe('?')
  },
)
