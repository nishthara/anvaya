import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NAME, namedFamily, PUNE } from '../support/named-family'
import { must } from '../support/people'
import { BAD, seeCase } from '../support/safety'

/** SPEC 22.5: a yes opens only what it is about, a name or the picture beside it. */
vi.setConfig({ testTimeout: 60_000 })
let all: Awaited<ReturnType<typeof namedFamily>>
let pictureId: string
beforeEach(async () => {
  all = await namedFamily()
  pictureId = await all.picture('the garden')
  await all.is({ pictureId })
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})
const yesTo = async (about: string) => {
  await all.decides('open', (await all.about(about)).id)
}
const sees = async (id: string) => must(await seeCase(all.lakshmi.call, id))
const waits = async () => (await all.cases()).map(({ about, yesOpensAll }) => [about, yesOpensAll])

describe.each(['intimate', 'child_sexual'] as const)('said of the picture: %s', (what) => {
  it('a yes to the name opens no picture that two people reported', async () => {
    await all.says(all.suresh, 'threats')
    await all.says(all.suresh, what)
    await all.says(all.kavya, what)
    await yesTo('threats')
    expect([await all.reads(), await waits()]).toEqual(['?', [[what, true]]])
    await yesTo(what)
    expect([await all.reads(), await waits()]).toEqual([NAME, []])
  })

  it('a yes to the picture opens no name that two people reported', async () => {
    await all.says(all.suresh, 'threats')
    await all.says(all.kavya, 'threats')
    await all.says(all.suresh, what)
    await yesTo(what)
    expect([await all.reads(), await waits()]).toEqual(['?', [['threats', true]]])
    await yesTo('threats')
    expect([await all.reads(), await waits()]).toEqual([NAME, []])
  })

  it.each(['threats', what])('when one spoke of each, both need an answer. First: %s', async (first) => {
    await all.says(all.suresh, 'threats')
    await all.says(all.kavya, what)
    expect((await waits()).map(([, opensAll]) => opensAll)).toEqual([false, false])
    expect((await all.cases()).map(({ needsBoth }) => needsBoth)).toEqual([true, true])
    const { id } = await all.about(first)
    await yesTo(first)
    expect(await sees(id)).toMatchObject({ decision: 'open', othersCanSee: false, needsBoth: true })
    expect([await all.reads(), await waits()]).toEqual(['?', [[first === what ? 'threats' : what, true]]])
    // Nothing beside them changes that.
    await all.is({ pictureId, city: PUNE })
    expect(await all.reads()).toBe('?')
    await all.decides('open')
    expect([await all.reads(), await waits()]).toEqual([NAME, []])
  })

  it('what one person said of the name, and nobody has to answer, has its answer with the picture', async () => {
    await all.says(all.kavya, 'other')
    await all.says(all.suresh, what)
    expect(await waits()).toEqual([[what, true]])
    await yesTo(what)
    await all.is({ pictureId: await all.picture('the river') })
    await all.says(all.suresh, what)
    expect(await all.reads()).toBe(NAME)
  })
})

describe('a yes to the name and a no to the picture', () => {
  it.each([
    ['the name first', true],
    ['the picture first', false],
  ] as const)('leave the name open beside another picture: %s', async (_, isNameFirst) => {
    await all.says(all.suresh, 'threats')
    await all.says(all.kavya, 'intimate')
    const saysNo = async () => all.decides('closed', (await all.about('intimate')).id)
    if (isNameFirst) await yesTo('threats')
    if (isNameFirst) expect(await all.cases()).toMatchObject([{ part: 'picture' }])
    await saysNo()
    if (!isNameFirst) await yesTo('threats')
    expect([await all.reads(), await waits()]).toEqual(['?', []])
    await all.is({ pictureId: await all.picture('the river') })
    expect(await all.reads()).toBe(NAME)
    await all.is({ pictureId: null })
    expect([await all.reads(), await waits()]).toEqual([NAME, []])
  })
})

it('what two people said of the name without a word for an admin waits until its owner asks', async () => {
  await all.says(all.suresh, 'other')
  await all.says(all.kavya, 'other')
  await all.says(all.suresh, 'intimate')
  expect(await all.cases()).toMatchObject([{ about: 'intimate', yesOpensAll: false, needsBoth: false }])
  const { id } = await all.about('intimate')
  await yesTo('intimate')
  expect(await sees(id)).toMatchObject({ othersCanSee: false, needsBoth: false })
  expect([await all.reads(), await waits()]).toEqual(['?', []])
  await all.asks()
  await all.decides('open')
  expect(await all.reads()).toBe(NAME)
})

it('a yes to the name leaves a held picture closed when its owner has asked about it', async () => {
  await all.says(all.suresh, 'threats')
  const held = await all.picture(`the river ${BAD}`)
  await all.is({ pictureId: held })
  await all.asks()
  await yesTo('threats')
  expect(await all.seen()).toMatchObject({ name: NAME, pictureId })
  expect(await all.cases()).toMatchObject([{ why: 'disputed', part: 'picture', yesOpensAll: true }])
  await all.decides('open')
  expect(await all.seen()).toMatchObject({ name: NAME, pictureId: held })
})
