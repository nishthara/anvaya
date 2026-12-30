import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { opens } from '../support/media'
import { NAME, namedFamily, PUNE } from '../support/named-family'
import { must } from '../support/people'
import { lookAt, seeCase } from '../support/safety'

/** SPEC 21.16 and 22.5: one report that a person's picture is about a child reaches the admins, and closes nothing. */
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
/** What everybody else has of it. */
const others = async () => {
  const seen = await all.seen()
  const isOpen = async (id: string) => opens(all.world, all.meera.call, id).then(Boolean, () => false)
  return [seen?.name, seen?.pictureId ? await isOpen(seen.pictureId) : null]
}
const about = async () => (await all.cases()).map((one) => [one.part, one.why, one.othersCanSee])
const copies = async () =>
  (await all.world.db.query('select from child_case where thing_id = $1', [all.arjun.id])).rows.length
const only = async () => (await all.cases())[0]?.id ?? ''

describe('one report', () => {
  beforeEach(async () => {
    await all.says(all.suresh, 'child_sexual')
  })

  it('makes a case, keeps a copy, and takes nothing from the others or its owner', async () => {
    expect(await about()).toEqual([['picture_and_name', 'child', true]])
    expect(await others()).toEqual([NAME, true])
    expect(await copies()).toBe(1)
    expect((await all.check()) ?? null).toBeNull()
    expect(must(await lookAt(all.lakshmi.call, await only(), { mayShowAChild: true })).files).toHaveLength(1)
  })

  it('leaves its owner free to change what stands beside it, which asks nobody again', async () => {
    await all.is({ pictureId: garden, city: PUNE })
    expect((await all.seen())?.city?.name).toBe('Pune')
    await all.is({ name: 'Arjun', pictureId: garden })
    expect([await others(), await about()]).toEqual([['Arjun', true], [['picture_and_name', 'child', true]]])
  })

  it('is one case however often the picture changes', async () => {
    for (const of of ['the river', 'the sea']) {
      await all.is({ pictureId: await all.picture(of) })
      await all.says(all.suresh, 'child_sexual')
      expect([await others(), (await about()).length]).toEqual([[NAME, true], 1])
    }
    // An admin is asked about one at a time, the newest first, and each has an answer of its own.
    for (let i = 0; i < 3; i += 1) await all.decides('open')
    expect([await others(), await about()]).toEqual([[NAME, true], []])
  })

  it('ends with a yes, also for whoever says it again', async () => {
    await all.decides('open')
    expect([await others(), await about()]).toEqual([[NAME, true], []])
    await all.says(all.suresh, 'child_sexual')
    expect([await others(), await about()]).toEqual([[NAME, true], []])
  })

  it('closes the picture with a no', async () => {
    await all.decides('closed')
    expect([await all.reads(), await about()]).toEqual(['?', []])
  })

  it('closes no name with a no once another picture stands there', async () => {
    await all.is({ pictureId: await all.picture('the river') })
    expect(must(await seeCase(all.lakshmi.call, await only()))).toMatchObject({ part: 'picture', othersCanSee: false })
    await all.decides('closed')
    await all.is({ pictureId: null, city: PUNE })
    expect(await all.reads()).toBe(NAME)
  })

  it.each(['child_sexual', 'intimate', 'other'] as const)(
    'is closed by a second one, in the same case, which nobody is asked twice: %s',
    async (second) => {
      const before = await only()
      const asked = async () =>
        (
          await all.world.db.query<{ at: string }>('select opened_at::text as at from admin_case where id = $1', [
            before,
          ])
        ).rows
      const first = await asked()
      await all.says(all.kavya, second)
      expect(await others()).toEqual(['?', null])
      expect((await all.cases()).map(({ id }) => id)).toEqual([before])
      expect(await asked()).toEqual(first)
      await all.decides('open')
      expect([await others(), await about()]).toEqual([[NAME, true], []])
    },
  )

  it('waits for an admin also when it is taken back', async () => {
    await all.world.settle()
    const { items } = must(await all.suresh.call('seeReports', {}))
    await all.takesBack(all.suresh, items[0]?.id ?? '')
    expect([await others(), await about()]).toEqual([[NAME, true], [['picture_and_name', 'child', true]]])
  })

  it('an admin answers each reported picture by itself, the newest first', async () => {
    const before = await only()
    const river = await all.picture('the river')
    await all.is({ name: 'Arjun', pictureId: river })
    await all.says(all.suresh, 'child_sexual')
    await all.decides('open')
    // The first picture still waits for its own answer, and closes nothing meanwhile.
    expect((await all.cases()).map(({ id }) => id)).toEqual([before])
    await all.is({ pictureId: river })
    expect(await others()).toEqual([NAME, true])
    // Others read the name without that picture, so it is about the picture alone.
    expect(must(await seeCase(all.lakshmi.call, before)).part).toBe('picture')
    await all.decides('open')
    expect([await others(), await about()]).toEqual([[NAME, true], []])
  })

  it('the name beside an older picture can be read after a no to a newer one', async () => {
    await all.is({ name: 'Arjun', pictureId: await all.picture('the river') })
    await all.says(all.suresh, 'child_sexual')
    await all.decides('closed')
    expect(await about()).toEqual([])
    await all.is({ pictureId: null })
    expect(await all.reads()).toBe(NAME)
  })

  it('the name can be read again once an admin says yes to it, and the picture’s case waits', async () => {
    await all.says(all.suresh, 'threats')
    await all.decides('closed', (await all.about('threats')).id)
    expect(await all.reads()).toBe('?')
    await all.asks()
    const asked = (await all.cases()).find(({ why }) => why !== 'child')
    expect(asked).toMatchObject({ yesOpensAll: true })
    await all.decides('open', asked?.id)
    expect(await others()).toEqual([NAME, true])
  })

  it('an admin answers what is said of the name by itself', async () => {
    await all.says(all.suresh, 'threats')
    const threat = await all.about('threats')
    expect(threat).toMatchObject({ needsBoth: false, yesOpensAll: true, othersCanSee: true })
    await all.decides('open', threat.id)
    expect(must(await seeCase(all.lakshmi.call, threat.id))).toMatchObject({ othersCanSee: true, needsBoth: false })
    expect([await others(), await about()]).toEqual([[NAME, true], [['picture', 'child', true]]])
  })
})

it('of a name without a picture, one report reaches nobody', async () => {
  await all.is({ pictureId: null })
  await all.says(all.suresh, 'child_sexual')
  expect([await all.reads(), await about()]).toEqual([NAME, []])
})
