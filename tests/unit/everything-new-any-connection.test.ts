import { expect, it } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createEverythingNew } from '../../web/src/flows/everything-new'

/** The same numbers each time. */
const dice = (seed: number) => () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648
  return seed / 2_147_483_648
}
interface One {
  id: string
  at: number
  isSaid: boolean
}
const stamp = (at: number) => new Date(at * 1000).toISOString()

type Dice = ReturnType<typeof dice>
const below = (roll: Dice, most: number) => Math.floor(roll() * most)

/** Things come and go, and pages of five are answered as the backend would. */
function backendWith(roll: Dice) {
  let clock = 1000
  let n = 0
  const there = { all: [] as One[], isShaky: true }
  const comes = () => {
    // Some come at the same moment.
    clock += below(roll, 3)
    n += 1
    there.all.unshift({ id: `t${String(n).padStart(4, '0')}`, at: clock, isSaid: roll() < 0.5 })
  }
  const goes = () => {
    const which = below(roll, there.all.length)
    there.all = there.all.filter((_, place) => place !== which)
  }
  const pageOf = (isSaid: boolean, before?: string) => {
    const [at = '', id = ''] = before?.split(' ') ?? []
    const isOlder = (one: One) => !before || one.at < Number(at) || (one.at === Number(at) && one.id < id)
    const rest = there.all
      .filter((one) => one.isSaid === isSaid && isOlder(one))
      .sort((one, other) => other.at - one.at || other.id.localeCompare(one.id))
    const last = rest.slice(0, 5).at(-1)
    return { shown: rest.slice(0, 5), next: last && rest.length > 5 ? `${String(last.at)} ${last.id}` : null }
  }
  const call = (async (name: string, { before }: { before?: string }) => {
    await Promise.resolve()
    if (name === 'seeProfile') return { ok: true, data: { id: 'me' } }
    if (name === 'seeCircles') return { ok: true, data: { items: [] } }
    if (there.isShaky && roll() < 0.1) return { ok: false, error: 'offline' }
    const { shown, next } = pageOf(name === 'seeNews', before)
    const said = ({ id, at }: One) => ({ turnId: id, arrivedAt: stamp(at) })
    const shared = ({ id, at }: One) => ({
      ...{ id, arrivedAt: stamp(at), isNew: true, post: {}, letter: null, memory: null },
    })
    return { ok: true, data: { items: shown.map((one) => (name === 'seeNews' ? said(one) : shared(one))), next } }
  }) as unknown as Call
  for (let left = below(roll, 60); left > 0; left -= 1) comes()
  return { there, comes, goes, call }
}

const SEEDS = Array.from({ length: 300 }, (_, n) => n + 1)
it.each(SEEDS)('everything new is there once, whatever the connection does, %i', async (seed) => {
  const roll = dice(seed)
  const { there, comes, goes, call } = backendWith(roll)
  const flow = createEverythingNew({ call, everyMs: 1_000_000 })
  const now = () => {
    const state = flow.now()
    return state.show === 'ready' ? state.data : null
  }
  const keys = () => now()?.things.map(({ key }) => key) ?? []
  const happens = async (what: number) => {
    if (what < 0.3) comes()
    else if (what < 0.45) goes()
    else if (what < 0.65) await flow.open()
    else await Promise.all([flow.more(), roll() < 0.3 ? flow.open() : null])
  }
  for (let step = 0; step < 25; step += 1) {
    await happens(roll())
    expect(new Set(keys()).size).toBe(keys().length)
  }
  // The connection stays now, and they go on until all of it is there.
  there.isShaky = false
  await flow.open()
  for (let tries = 0; now()?.more !== 'none' && tries < 100; tries += 1) await flow.more()
  expect(now()?.more).toBe('none')
  expect(keys().sort()).toEqual(there.all.map(({ id }) => id).sort())
  const times = there.all.map(({ at }) => stamp(at)).sort()
  expect(now()?.things.map(({ at }) => at)).toEqual(times.reverse())
  flow.close()
})
