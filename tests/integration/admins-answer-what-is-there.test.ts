import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PASSWORD, relativeIn, seeProfile, setRole } from '../support/circles'
import type { Someone } from '../support/circles'
import { closeAccount } from '../support/closing'
import { asks, renames, tells } from '../support/conversations'
import { must } from '../support/people'
import {
  admin,
  BAD,
  casesOf,
  decide,
  dispute,
  lookAt,
  NOT_FOUND,
  onlyCase,
  picturePost,
  postOf,
  report,
  safeFamily,
  takeBackReport,
} from '../support/safety'
import type { SafeFamily } from '../support/safety'
import { removeMyTag, seeMyTag, setMyTag, takeOutTag } from '../support/tags'
import { seePost } from '../support/timelines'

/** SPEC 22.5 and 22.8: an admin reads what is there now, and answers only what they have read. */
vi.setConfig({ testTimeout: 60_000 })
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
const cases = () => casesOf(the(lakshmi).call)
const only = () => onlyCase(the(lakshmi).call)
const decides = async (decision: 'open' | 'closed') => {
  must(await decide(the(lakshmi).call, (await only()).id, decision))
  await settle()
}
const says = async (
  one: Someone | undefined,
  category: Parameters<typeof report>[2],
  what: Parameters<typeof report>[1],
) => {
  const said = must(await report(the(one).call, what, category))
  await settle()
  return said.id
}
const takesBack = async (one: Someone | undefined, reportId: string) => {
  must(await takeBackReport(the(one).call, reportId))
  await settle()
}

describe('once others can read it no more, it is there for no admin', () => {
  const WORDS = 'I will find you'
  const NEWER = `Something ${BAD}`
  const isGone = async (what: Parameters<typeof report>[1], goes: () => Promise<unknown>) => {
    await says(suresh, 'threats', what)
    const { id } = await only()
    await goes()
    await settle()
    expect([await cases(), 'somethingWaits' in must(await seeProfile(the(lakshmi).call))]).toEqual([[], false])
    expect(await lookAt(the(lakshmi).call, id)).toEqual(NOT_FOUND)
  }

  describe('a title', () => {
    const titled = async () => {
      const { meera, appa, circle } = family
      const thread = await asks(meera, circle, appa)
      await tells(appa, meera, thread)
      await settle()
      must(await renames(meera.call, thread, WORDS))
      await settle()
      return thread
    }
    const newer = async (by: Someone, thread: { id: string }) => {
      must(await renames(by.call, thread as never, NEWER))
      await settle()
    }

    it('that was taken away', async () => {
      const thread = await titled()
      await isGone({ kind: 'thread', id: thread.id }, async () => must(await renames(family.meera.call, thread, null)))
    })

    it('that was taken away while a newer one is held', async () => {
      const thread = await titled()
      await isGone({ kind: 'thread', id: thread.id }, async () => {
        await newer(family.meera, thread)
        must(await renames(family.appa.call, thread, null))
      })
    })

    it('of somebody who closed their account while a newer one is held', async () => {
      const thread = await titled()
      await isGone({ kind: 'thread', id: thread.id }, async () => {
        await newer(family.appa, thread)
        must(await closeAccount(family.meera.call, { password: PASSWORD }))
      })
    })
  })

  describe('what somebody says of themselves', () => {
    const says = async (words: string) => {
      must(await setMyTag(family.arjun.call, family.circle, { words }))
      await settle()
    }
    const what = async () =>
      ({ kind: 'tag', id: must(await seeMyTag(family.arjun.call, family.circle)).tag?.id ?? '' }) as never

    const coreTakesItOut = async () => {
      must(await setRole(family.arjun.call, family.circle, family.meera.id, 'core'))
      return takeOutTag(family.meera.call, family.circle, family.arjun.id)
    }

    it.each([
      ['they take it away', () => removeMyTag(family.arjun.call, family.circle)],
      ['a core member takes it out', coreTakesItOut],
      [
        'it says something from the list',
        () => setMyTag(family.arjun.call, family.circle, { of: null, what: 'uncle' }),
      ],
    ])('when %s, also while newer words are held', async (_how, goes) => {
      await says(WORDS)
      await isGone(await what(), async () => {
        await says(NEWER)
        must<unknown>(await goes())
      })
    })
  })
})

describe('an admin answers only what they have read', () => {
  const picture = async () => {
    const { postId } = await picturePost(family, 'the garden')
    await settle()
    return postId
  }

  it('also when more is said of what is closed already', async () => {
    const it = postOf(await picture())
    await says(family.meera, 'threats', it)
    await says(family.appa, 'other', it)
    const read = await only()
    const more = await says(family.appa, 'intimate', it)
    expect(await decide(the(lakshmi).call, read.id, 'open')).toMatchObject({ error: 'look_again' })
    const now = await only()
    expect(now).toMatchObject({ id: read.id, about: 'intimate' })
    await takesBack(family.appa, more)
    expect(await decide(the(lakshmi).call, now.id, 'open')).toMatchObject({ error: 'look_again' })
    expect((await only()).about).toBe('threats')
    await decides('open')
  })

  it('also when its author has asked for a look', async () => {
    const it = postOf(await picture())
    await says(family.meera, 'other', it)
    await says(family.appa, 'other', it)
    must(await dispute(family.arjun.call, it))
    const read = await only()
    await says(family.appa, 'intimate', it)
    expect(await decide(the(lakshmi).call, read.id, 'open')).toMatchObject({ error: 'look_again' })
    expect((await only()).about).toBe('intimate')
  })

  it.each(['open', 'closed'] as const)('its author gets one, %s, whoever takes a report back', async (decision) => {
    const it = postOf(await picture())
    const mine = await says(family.meera, 'threats', it)
    await decides('open')
    await says(family.appa, 'child_sexual', postOf(await picture()))
    must(await dispute(family.arjun.call, it))
    const isAsked = async () => (await cases()).filter(({ why }) => why !== 'child').length
    expect(await isAsked()).toBe(1)
    await takesBack(family.meera, mine)
    expect(await isAsked()).toBe(1)
    const asked = (await cases()).find(({ why }) => why !== 'child')
    must(await decide(the(lakshmi).call, asked?.id ?? '', decision))
    expect(await isAsked()).toBe(0)
  })

  it('and nobody has to answer once it is open again by itself', async () => {
    const it = postOf(await picture())
    await says(family.meera, 'threats', it)
    await decides('open')
    const mine = await says(family.appa, 'intimate', it)
    must(await dispute(family.arjun.call, it))
    await takesBack(family.appa, mine)
    must(await seePost(the(kavya).call, it.id))
    expect(await cases()).toEqual([])
    const { sent } = family.world.email
    const before = sent.length
    await says(suresh, 'intimate', it)
    expect(await only()).toMatchObject({ about: 'intimate' })
    expect(sent).toHaveLength(before + 1)
  })
})
