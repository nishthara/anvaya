import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteMedia } from '../support/media'
import { NAME, namedFamily, PUNE } from '../support/named-family'
import { must } from '../support/people'
import { lookAt, onlyCase, seeReports } from '../support/safety'

/** SPEC 22: what somebody says of a picture beside a name, or an admin decides about it, follows the picture. */
vi.setConfig({ testTimeout: 60_000 })
let all: Awaited<ReturnType<typeof namedFamily>>
beforeEach(async () => {
  all = await namedFamily()
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})

describe('what is said of a picture', () => {
  let garden: string
  beforeEach(async () => {
    garden = await all.picture('the garden')
    await all.is({ pictureId: garden })
  })

  it('closes the name too after a no, until an admin says yes to that beside another picture', async () => {
    await all.says(all.suresh, 'intimate')
    await all.says(all.kavya, 'intimate')
    expect(await all.reads()).toBe('?')
    await all.decides('closed', (await all.about('intimate')).id)
    await all.is({ city: PUNE, pictureId: garden })
    expect(await all.reads()).toBe('?')
    await all.is({ pictureId: await all.picture('the river') })
    expect([await all.reads(), await all.cases()]).toEqual(['?', []])
    await all.asks()
    expect(await onlyCase(all.lakshmi.call)).toMatchObject({ why: 'disputed', part: 'name' })
    await all.decides('open')
    expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
    await all.is({ city: PUNE, pictureId: await all.picture('the sea') })
    expect(await all.reads()).toBe(NAME)
  })

  it('is asked about again and again, and a yes to it ends the no to the name', async () => {
    await all.says(all.suresh, 'child_sexual')
    await all.says(all.kavya, 'intimate')
    await all.decides('closed')
    await all.is({ name: 'Arjun', pictureId: garden })
    expect(await all.reads()).toBe('?')
    await all.is({ name: NAME, pictureId: garden })
    await all.asks()
    expect(await onlyCase(all.lakshmi.call)).toMatchObject({ part: 'picture_and_name' })
    await all.decides('open')
    expect(await all.reads()).toBe(NAME)
    await all.is({ pictureId: await all.picture('the river') })
    expect(await all.reads()).toBe(NAME)
  })

  it.each(['closed', 'open'] as const)('closes every name that stood beside it at a no, and then: %s', async (then) => {
    const river = () => all.picture('the river')
    await all.says(all.suresh, 'intimate')
    await all.says(all.kavya, 'intimate')
    await all.decides('closed')
    await all.is({ name: 'Arjun', pictureId: garden })
    await all.asks()
    await all.decides(then)
    expect(await all.reads()).toBe(then === 'open' ? 'Arjun' : '?')
    await all.is({ name: NAME, pictureId: await river() })
    expect(await all.reads()).toBe('?')
    await all.is({ name: 'Arjun', pictureId: await river() })
    expect(await all.reads()).toBe(then === 'open' ? 'Arjun' : '?')
    await all.is({ name: NAME, pictureId: await river() })
    await all.asks()
    expect(await onlyCase(all.lakshmi.call)).toMatchObject({ part: 'name' })
    await all.decides('open')
    expect(await all.reads()).toBe(NAME)
  })

  it('is told to its author, who can ask and be let through', async () => {
    await all.says(all.suresh, 'intimate')
    await all.decides('closed', await pictureCase())
    expect(await all.check()).toMatchObject({ status: 'held' })
    await all.asks()
    expect(await all.check()).toMatchObject({ status: 'disputed' })
    await all.decides('open')
    expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
  })

  it('stands beside what the same person says of the name', async () => {
    await all.says(all.suresh, 'threats')
    const later = await all.says(all.suresh, 'intimate')
    expect(must(await seeReports(all.suresh.call)).items).toHaveLength(2)
    expect(await all.reads()).toBe(NAME)
    expect((await all.about('threats')).othersCanSee).toBe(true)
    must(await deleteMedia(all.arjun.call, garden))
    await all.settle()
    const one = await onlyCase(all.lakshmi.call)
    expect(one).toMatchObject({ about: 'threats' })
    expect(must(await lookAt(all.lakshmi.call, one.id)).files).toEqual([])
    await all.takesBack(all.suresh, later)
    expect(await all.cases()).toHaveLength(1)
  })

  it('is asked about when an admin had left the name open, whatever happens to a city', async () => {
    await all.is({ city: PUNE, pictureId: garden })
    await all.says(all.suresh, 'threats')
    await all.decides('open')
    await all.says(all.kavya, 'intimate')
    expect(await onlyCase(all.lakshmi.call)).toMatchObject({ about: 'intimate', othersCanSee: true })
    await all.is({ pictureId: garden })
    expect(await onlyCase(all.lakshmi.call)).toMatchObject({ about: 'intimate', othersCanSee: true })
  })

  it('and of the name closes both, and each needs a yes of its own', async () => {
    await all.says(all.suresh, 'threats')
    await all.says(all.kavya, 'intimate')
    expect(await all.reads()).toBe('?')
    expect((await all.about('intimate')).part).toBe('picture_and_name')
    expect((await all.about('threats')).part).toBe('name')
    expect(await all.cases()).toHaveLength(2)
    await all.decides('closed', (await all.about('intimate')).id)
    await all.decides('open', (await all.about('threats')).id)
    expect(await all.reads()).toBe('?')
    await all.asks()
    await all.decides('open')
    expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
  })

  /** A picture that one person said is intimate reaches an admin once the name does too. */
  async function pictureCase(): Promise<string> {
    await all.says(all.kavya, 'intimate')
    return (await all.about('intimate')).id
  }
})

it('two people closed it, its picture is deleted, and an admin still reads what waits', async () => {
  const garden = await all.picture('the garden')
  await all.is({ pictureId: garden })
  await all.says(all.suresh, 'threats')
  await all.says(all.kavya, 'intimate')
  must(await deleteMedia(all.arjun.call, garden))
  await all.settle()
  const waiting = await all.cases()
  expect(waiting.map((one) => one.about)).toEqual(['threats'])
  for (const { id } of waiting) expect((await lookAt(all.lakshmi.call, id)).ok).toBe(true)
  await all.decides('open')
  expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
})
