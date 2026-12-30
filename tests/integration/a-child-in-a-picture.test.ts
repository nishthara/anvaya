import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PASSWORD } from '../support/circles'
import { closeAccount } from '../support/closing'
import { NAME, namedFamily } from '../support/named-family'
import { must } from '../support/people'
import { BAD, lookAt, mark } from '../support/safety'

/** SPEC 22.4: that a picture beside a name is about a child reaches the admins at once, and closes it once two have spoken, in any order. */
vi.setConfig({ testTimeout: 60_000 })
let all: Awaited<ReturnType<typeof namedFamily>>
beforeEach(async () => {
  all = await namedFamily()
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})

const CATEGORIES = ['child_sexual', 'intimate', 'threats', 'other'] as const
const childCases = async () => (await all.cases()).filter(({ why }) => why === 'child')
const kept = async () => (await all.world.db.query('select from child_case')).rows.length

describe.each(CATEGORIES)('somebody says that it is about a child, and somebody else says %s', (second) => {
  const child = () => all.says(all.suresh, 'child_sexual')
  const other = () => all.says(all.kavya, second)
  const isHeard = (isFirst: boolean) => isFirst || second === 'child_sexual'

  it.each([true, false])('of a picture that nobody has looked at, the one about a child first: %s', async (isFirst) => {
    await all.is({ pictureId: await all.picture('the garden') })
    await (isFirst ? child() : other())
    const cases = isHeard(isFirst) ? 1 : 0
    expect([await all.reads(), (await childCases()).length, await kept()]).toEqual([NAME, cases, cases])
    await (isFirst ? other() : child())
    expect(await all.reads()).toBe('?')
    expect([(await childCases()).length, await kept()]).toEqual([1, 1])
  })

  it.each([true, false])('of one that an admin has let through, the one about a child first: %s', async (isFirst) => {
    const pictureId = await all.picture(mark('intimate', 0.97))
    await all.is({ pictureId })
    await all.asks()
    await all.decides('open')
    await (isFirst ? child() : other())
    const cases = isHeard(isFirst) ? 1 : 0
    expect([(await childCases()).length, await kept()]).toEqual([cases, cases])
    await (isFirst ? other() : child())
    expect([(await childCases()).length, await kept()]).toEqual([1, 1])
    await all.decides('open', (await childCases())[0]?.id)
    expect(await childCases()).toEqual([])
    expect(await all.seen()).toMatchObject({ pictureId })
  })
})

it('counts as well when its author brings back the name that somebody else had spoken of', async () => {
  const pictureId = await all.picture('the garden')
  await all.is({ pictureId })
  await all.says(all.suresh, 'threats')
  await all.is({ name: 'Bharat', pictureId })
  await all.says(all.kavya, 'child_sexual')
  expect([await all.reads(), (await childCases()).length]).toEqual(['Bharat', 1])
  await all.is({ pictureId })
  expect(await all.reads()).toBe('?')
  // Its words are kept as they were each time.
  expect([(await childCases()).length, await kept()]).toEqual([1, 2])
  await all.is({ pictureId: await all.picture('the river') })
  const [one] = await childCases()
  const read = await lookAt(all.lakshmi.call, one?.id ?? '', { mayShowAChild: true })
  // All that stood beside it when somebody spoke of it, because a no closes the last of these too.
  expect(read).toMatchObject({
    ok: true,
    data: { words: 'Bharat', files: [{ kind: 'picture' }], earlier: [{ words: NAME }] },
  })
})

it('an admin reads all that a yes is for, and what it was before', async () => {
  const pictureId = await all.picture('the garden')
  await all.is({ pictureId })
  await all.says(all.suresh, 'child_sexual')
  await all.says(all.kavya, 'intimate')
  await all.is({ pictureId, city: { name: `Town ${BAD}`, country: 'IN' } })
  const [one] = await childCases()
  const read = await lookAt(all.lakshmi.call, one?.id ?? '', { mayShowAChild: true })
  expect(read).toMatchObject({ ok: true, data: { earlier: [{ words: NAME }] } })
  expect(JSON.stringify(read)).toContain(`Town ${BAD}`)
})

it('counts as well while a look holds a city that came with the name', async () => {
  const pictureId = await all.picture('the garden')
  await all.is({ pictureId })
  await all.says(all.suresh, 'threats')
  await all.is({ name: 'Bharat', pictureId })
  await all.says(all.kavya, 'child_sexual')
  await all.is({ pictureId, city: { name: `Town ${BAD}`, country: 'IN' } })
  expect([(await childCases()).length, await kept()]).toEqual([1, 2])
})

it('of a name whose picture has gone, an admin reads only the name', async () => {
  await all.is({ pictureId: await all.picture('the garden') })
  await all.says(all.suresh, 'threats')
  await all.is({ pictureId: null })
  await all.says(all.kavya, 'child_sexual')
  const [one] = await childCases()
  const read = await lookAt(all.lakshmi.call, one?.id ?? '', { mayShowAChild: true })
  expect(read).toMatchObject({ ok: true, data: { words: NAME, files: [] } })
})

it('what two said before a yes closes nothing beside a new picture, but the admins hear of it', async () => {
  await all.is({})
  await all.says(all.suresh, 'threats')
  await all.says(all.kavya, 'other')
  await all.decides('open')
  await all.is({ pictureId: await all.picture('the garden') })
  await all.says(all.suresh, 'child_sexual')
  expect([await all.reads(), (await childCases()).length, await kept()]).toEqual([NAME, 1, 1])
  await all.says(all.kavya, 'other')
  expect(await all.reads()).toBe('?')
})

it.each(['before', 'after'])(
  'counts too when whoever said it closed their account %s the other spoke',
  async (when) => {
    const goes = async () => {
      must(await closeAccount(all.suresh.call, { password: PASSWORD }))
      await all.settle()
    }
    await all.is({ pictureId: await all.picture('the garden') })
    await all.says(all.suresh, 'child_sexual')
    if (when === 'before') await goes()
    await all.says(all.kavya, 'other')
    if (when === 'after') await goes()
    expect([await all.reads(), await childCases(), await kept()]).toMatchObject(['?', [{ about: 'child_sexual' }], 1])
  },
)

it.each(['intimate', 'other'] as const)(
  'is heard and kept once it is closed, after they had said %s',
  async (first) => {
    await all.is({ pictureId: await all.picture('the garden') })
    await all.says(all.suresh, 'intimate')
    await all.says(all.kavya, first)
    expect([await all.reads(), await childCases(), await kept()]).toEqual(['?', [], 0])
    await all.says(all.kavya, 'child_sexual')
    expect([(await childCases()).length, await kept()]).toEqual([1, 1])
  },
)

it.each(['intimate', 'child_sexual'] as const)(
  'one person alone makes no other case, also with a picture later: %s',
  async (what) => {
    await all.is({})
    await all.says(all.suresh, what)
    await all.is({ pictureId: await all.picture('the garden') })
    for (const more of ['other', 'intimate'] as const) await all.says(all.suresh, more)
    expect([await all.reads(), await all.cases(), await kept()]).toEqual([NAME, [], 0])
    await all.says(all.suresh, 'child_sexual')
    expect([await all.reads(), (await all.cases()).length, await kept()]).toEqual([NAME, 1, 1])
  },
)
