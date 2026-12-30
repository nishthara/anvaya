import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateProfile } from '../support/circles'
import { DELHI, NAME, namedFamily, NO_CITY, PUNE } from '../support/named-family'
import { must } from '../support/people'
import { BAD, decide, holdBack, lookAt, onlyCase } from '../support/safety'

/** SPEC 22.8: what somebody reported or an admin decided about a name follows the name, whatever stands beside it. */
vi.setConfig({ testTimeout: 60_000 })
let all: Awaited<ReturnType<typeof namedFamily>>
beforeEach(async () => {
  all = await namedFamily()
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})

/** What stands beside the name at first, and later. */
const BESIDE: Record<string, () => Promise<[object, object]>> = {
  'a city is added': () => Promise.resolve([{}, { city: PUNE }]),
  'a city changes': () => Promise.resolve([{ city: PUNE }, { city: DELHI }]),
  'a city goes': () => Promise.resolve([{ city: PUNE }, {}]),
  'a picture is added': async () => [{}, { pictureId: await all.picture('the garden') }],
  'a picture changes': async () => [
    { pictureId: await all.picture('the garden') },
    { pictureId: await all.picture('the river') },
  ],
  'a picture goes': async () => [{ pictureId: await all.picture('the garden') }, {}],
  'both change': async () => [
    { city: PUNE, pictureId: await all.picture('the garden') },
    { city: DELHI, pictureId: await all.picture('the river') },
  ],
}

describe.each(Object.keys(BESIDE))('beside a name: %s', (way) => {
  let later: object
  beforeEach(async () => {
    const [first, then] = (await BESIDE[way]?.()) ?? [{}, {}]
    later = then
    await all.is(first)
  })

  it('what was reported about the name goes on waiting, and an admin reads it', async () => {
    await all.says(all.suresh, 'threats')
    const before = await onlyCase(all.lakshmi.call)
    await all.is(later)
    expect(await onlyCase(all.lakshmi.call)).toMatchObject({
      id: before.id,
      about: 'threats',
      part: 'name',
      othersCanSee: true,
    })
    expect(must(await lookAt(all.lakshmi.call, before.id)).words).toContain(NAME)
    await all.decides('closed')
    expect([await all.reads(), await all.cases()]).toEqual(['?', []])
  })

  it('a no to the name holds, and a yes ends it', async () => {
    await all.says(all.suresh, 'threats')
    await all.decides('closed')
    await all.is(later)
    expect(await all.reads()).toBe('?')
    expect(await all.check()).toMatchObject({ status: 'held' })
    await all.asks()
    await all.decides('open')
    expect(await all.reads()).toBe(NAME)
    await all.is({ city: { name: 'Chennai', country: 'IN' } })
    expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
  })

  it('two people closed the name, and it stays so', async () => {
    await all.says(all.suresh, 'other')
    await all.says(all.kavya, 'other')
    expect(await all.reads()).toBe('?')
    await all.is(later)
    expect([await all.reads(), (await all.check())?.status]).toEqual(['?', 'held'])
    await all.asks()
    await all.decides('open')
    expect(await all.reads()).toBe(NAME)
  })

  it('one before and one after close it together', async () => {
    await all.says(all.suresh, 'threats')
    await all.is(later)
    await all.says(all.kavya, 'other')
    expect(await all.reads()).toBe('?')
    expect(await onlyCase(all.lakshmi.call)).toMatchObject({ about: 'threats', othersCanSee: false })
  })

  it('what is reported after a yes waits for an answer of its own', async () => {
    await all.says(all.suresh, 'threats')
    await all.decides('open')
    await all.is(later)
    expect(await all.cases()).toEqual([])
    await all.says(all.kavya, 'violence')
    expect(await onlyCase(all.lakshmi.call)).toMatchObject({ decision: 'waiting', othersCanSee: true })
    await all.says(all.appa, 'other')
    expect(await all.reads()).toBe('?')
  })
})

describe('a no to a name', () => {
  beforeEach(async () => {
    await all.is({})
    await all.says(all.suresh, 'threats')
    await all.decides('closed')
  })

  it('holds when its author goes to another name and back', async () => {
    await all.is({ name: 'Arjun' })
    expect(await all.reads()).toBe('Arjun')
    await all.is({ city: PUNE })
    expect([await all.reads(), (await all.check())?.status]).toEqual(['?', 'held'])
    await all.is({ name: 'Arjun', city: PUNE })
    expect(await all.reads()).toBe('Arjun')
    await all.is({})
    expect(await all.reads()).toBe('?')
  })

  it.each(['I WILL find you', 'I  will find\u00a0you', 'I will find you\u200b'])('holds for %j', async (same) => {
    await all.is({ name: same, city: PUNE })
    expect(await all.reads()).toBe('?')
  })

  it('comes from a question of its author too', async () => {
    await all.is({ name: 'Arjun' })
    await all.is({ name: `Something ${BAD}` })
    await all.asks()
    await all.decides('closed')
    await all.is({ name: `Something ${BAD}`, city: PUNE })
    expect([await all.reads(), (await all.check())?.answered]).toEqual(['Arjun', 'once'])
  })
})

it('a no holds while a newer city is looked at', async () => {
  await all.is({ city: PUNE })
  await all.says(all.suresh, 'threats')
  const letGo = holdBack(all)
  const changing = updateProfile(all.arjun.call, { ...NO_CITY, name: NAME, city: DELHI })
  must(await changing)
  const one = await onlyCase(all.lakshmi.call)
  must(await decide(all.lakshmi.call, one.id, 'closed'))
  expect(await all.reads()).toBe('?')
  letGo()
  await all.settle()
  expect([await all.reads(), await all.cases()]).toEqual(['?', []])
})

it('an admin who saw another picture has to look again', async () => {
  await all.is({ pictureId: await all.picture('the garden') })
  await all.says(all.suresh, 'threats')
  const one = await onlyCase(all.lakshmi.call)
  await all.is({ pictureId: await all.picture('the river') })
  expect(await decide(all.lakshmi.call, one.id, 'open')).toMatchObject({ ok: false, error: 'look_again' })
  await all.decides('open')
  expect(await all.reads()).toBe(NAME)
})

it('a yes to a name lets nothing new through beside it', async () => {
  await all.is({})
  await all.says(all.suresh, 'threats')
  await all.decides('open')
  await all.is({ pictureId: await all.picture(BAD) })
  expect(await all.seen()).toMatchObject({ name: NAME })
  expect((await all.check())?.status).toBe('held')
  await all.is({ city: { name: `Something ${BAD}`, country: 'IN' } })
  expect((await all.check())?.status).toBe('held')
})

it('whoever takes a report back after a no opens nothing', async () => {
  await all.is({})
  const mine = await all.says(all.suresh, 'threats')
  await all.decides('closed')
  await all.is({ city: PUNE })
  await all.takesBack(all.suresh, mine)
  expect(await all.reads()).toBe('?')
})

it('whoever closed a name can say so once more, and it stays closed', async () => {
  await all.is({})
  await all.says(all.suresh, 'other')
  await all.says(all.kavya, 'other')
  await all.says(all.suresh, 'threats')
  expect(await all.reads()).toBe('?')
  expect(await onlyCase(all.lakshmi.call)).toMatchObject({ about: 'threats' })
  await all.is({ city: PUNE })
  expect(await all.reads()).toBe('?')
})

describe('what the release before this one wrote down', () => {
  /** It had one fingerprint of all that is there. */
  const asBefore = async () => {
    await all.world.db.query(
      `update safety_check set content = split_part(content, ' ', 2) where person_id = $1 and content like '% %'`,
      [all.arjun.id],
    )
    const { rows } = await all.world.db.query<{ whole: string }>(
      'select content as whole from safety_check where person_id = $1',
      [all.arjun.id],
    )
    await all.world.db.query(
      'update admin_case set content = $2, whole = null, answered_for = null, part = null where thing_id = $1',
      [all.arjun.id, rows[0]?.whole],
    )
    await all.world.db.query('update report set content = $1', [rows[0]?.whole])
  }

  it('stays closed after a no, and its author can ask', async () => {
    await all.is({})
    await all.says(all.suresh, 'threats')
    await all.decides('closed')
    await asBefore()
    expect((await all.check())?.status).toBe('held')
    await all.is({ language: 'ta-IN' })
    expect(await all.reads()).toBe('?')
    await all.asks()
    await all.decides('open')
    expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
  })

  it('goes on waiting, and two people still close it', async () => {
    await all.is({})
    await all.says(all.suresh, 'threats')
    await asBefore()
    const { id } = await onlyCase(all.lakshmi.call)
    expect(must(await lookAt(all.lakshmi.call, id)).words).toBe(NAME)
    expect((await onlyCase(all.lakshmi.call)).part).toBeNull()
    await all.says(all.kavya, 'other')
    expect(await all.reads()).toBe('?')
    await all.decides('open')
    expect(await all.reads()).toBe(NAME)
  })

  it('is looked at again and opens nothing that is held', async () => {
    await all.is({ name: 'Arjun' })
    await all.is({ name: `Something ${BAD}` })
    await asBefore()
    await all.settle()
    await all.is({ name: `Something ${BAD}`, city: PUNE })
    expect([await all.reads(), (await all.check())?.status]).toEqual(['Arjun', 'held'])
  })
})
