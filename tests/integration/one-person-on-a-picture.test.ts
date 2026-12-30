import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NAME, namedFamily } from '../support/named-family'
import { BAD } from '../support/safety'

/** SPEC 21.16: a picture of somebody needs two people, whatever one of them says of the name beside it, and in any order. */
vi.setConfig({ testTimeout: 60_000 })
let all: Awaited<ReturnType<typeof namedFamily>>
let garden: string
beforeEach(async () => {
  all = await namedFamily()
  garden = await all.picture('the garden')
  await all.is({ pictureId: garden })
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})

const about = async () => (await all.cases()).map((one) => [one.part, one.about, one.othersCanSee]).toSorted()
const THREAT = ['name', 'threats', true]
const inBothOrders = <T>(one: T, other: T) => [
  [one, other],
  [other, one],
]
type Category = Parameters<typeof all.says>[1]
/** A newer name is held, while others go on reading the one before it. */
const holdsANewer = () => all.is({ name: `Something ${BAD}`, pictureId: garden })

describe.each(['child_sexual', 'intimate'] as const)('what one person says is %s', (ofThePicture) => {
  /** Only that it is about a child reaches the admins at once, and that closes nothing. */
  const heard = (part: string) => (ofThePicture === 'child_sexual' ? [[part, ofThePicture, true]] : [])

  it.each(inBothOrders<Category>(ofThePicture, 'threats'))('closes nothing: %s, then %s', async (...said) => {
    for (const one of said) await all.says(all.suresh, one)
    expect([await all.reads(), await about()]).toEqual([NAME, [THREAT, ...heard('picture_and_name')]])
  })

  it.each(inBothOrders<Category>(ofThePicture, 'threats'))(
    'nor while a newer name is held: %s, then %s',
    async (...said) => {
      await holdsANewer()
      for (const one of said) await all.says(all.suresh, one)
      expect([await all.reads(), await about()]).toEqual([NAME, [THREAT, ...heard('picture_and_name')]])
    },
  )

  it('nor once an admin has left the name open', async () => {
    await all.says(all.suresh, 'threats')
    await all.decides('open')
    await all.says(all.suresh, ofThePicture)
    // The name has had its yes, so a no would be to the picture alone.
    expect([await all.reads(), await about()]).toEqual([NAME, heard('picture')])
  })

  it('counts as soon as somebody else says anything', async () => {
    await all.says(all.suresh, ofThePicture)
    await all.says(all.suresh, 'threats')
    await all.says(all.kavya, 'other')
    expect(await all.reads()).toBe('?')
    expect(await about()).toEqual([
      ['name', 'threats', false],
      ['picture_and_name', ofThePicture, false],
    ])
  })
})

describe('of two people', () => {
  const sayBoth = async (isSureshFirst: boolean) => {
    const suresh = async () => all.says(all.suresh, 'threats')
    if (!isSureshFirst) {
      const kavyas = await all.says(all.kavya, 'intimate')
      return { kavyas, sureshs: await suresh() }
    }
    const sureshs = await suresh()
    return { sureshs, kavyas: await all.says(all.kavya, 'intimate') }
  }

  it.each([true, false])('either can let go of what they said, whoever came first: %s', async (isSureshFirst) => {
    const first = await sayBoth(isSureshFirst)
    expect([await all.reads(), (await about()).length]).toEqual(['?', 2])
    await all.takesBack(all.suresh, first.sureshs)
    expect([await all.reads(), await about()]).toEqual([NAME, []])
    const sureshs = await all.says(all.suresh, 'threats')
    expect([await all.reads(), (await about()).length]).toEqual(['?', 2])
    await all.takesBack(all.kavya, first.kavyas)
    expect([await all.reads(), await about()]).toEqual([NAME, [THREAT]])
    await all.takesBack(all.suresh, sureshs)
    expect([await all.reads(), await about()]).toEqual([NAME, []])
  })

  it.each([true, false])(
    'only the picture is left to ask about, while a newer name is held: %s',
    async (isSureshFirst) => {
      await holdsANewer()
      await sayBoth(isSureshFirst)
      expect([await all.reads(), await about()]).toEqual(['?', [['picture_and_name', 'intimate', false]]])
    },
  )

  it('one is left when the other name has gone', async () => {
    await sayBoth(true)
    await all.is({ name: 'Arjun', pictureId: garden })
    expect([await all.reads(), await about()]).toEqual(['Arjun', []])
    await all.says(all.suresh, 'other')
    expect([await all.reads(), await about()]).toEqual(['?', [['picture_and_name', 'intimate', false]]])
  })

  it('one is left when the other takes back what an admin had answered', async () => {
    const sureshs = await all.says(all.suresh, 'threats')
    await all.decides('open')
    await all.says(all.kavya, 'intimate')
    expect(await about()).toEqual([['picture', 'intimate', true]])
    await all.takesBack(all.suresh, sureshs)
    expect([await all.reads(), await about()]).toEqual([NAME, []])
  })
})
