import { describe, expect, it, vi } from 'vitest'
import { createDeleteCircle, createDeletedCircles } from '../../web/src/flows/delete-circle'
import type { Passkeys } from '../../web/src/flows/passkeys'
import { no, scripted, yes } from '../support/flows'

const done = yes({ done: true })
const list = (...items: unknown[]) => yes({ items, next: null })
const RAMAN = { id: 'raman', name: 'Raman family', goneForGoodAt: '2027-01-25T10:00:00.000Z' }

const opened = async (answers: object = {}, use: () => Promise<unknown> = () => Promise.resolve({ id: 'key' })) => {
  const backend = scripted({
    ...{ seeCircle: yes({ id: 'raman', name: 'Raman family', members: [] }), closeCircle: done },
    ...{ seeClosure: yes({ needs: 'name_and_proof', keptForDays: 30 }), seeWaysIn: yes({ hasPassword: true }) },
    ...{ startProof: yes({ options: {} }), ...answers },
  })
  const asks = vi.fn(use)
  const flow = createDeleteCircle(backend.call, { use: asks } as unknown as Passkeys, 'raman' as never)
  await flow.open()
  return { ...backend, asks, flow, sent: () => backend.asked.filter(({ name }) => name === 'closeCircle') }
}

describe('deleting a circle', () => {
  it('needs only a yes while they know of nothing in it', async () => {
    const { flow, sent } = await opened({ seeClosure: yes({ needs: 'yes', keptForDays: 30 }) })
    expect(flow.now()).toMatchObject({ show: 'ask', name: 'Raman family', needs: 'yes', keptForDays: 30 })
    expect(await flow.remove()).toBe(true)
    expect(sent()).toEqual([{ name: 'closeCircle', input: { circleId: 'raman' } }])
    expect(flow.now()).toEqual({ show: 'deleted', name: 'Raman family' })
  })

  it('asks for the name and the password once something came into it meanwhile', async () => {
    const { flow, answers, sent } = await opened({
      seeClosure: yes({ needs: 'yes', keptForDays: 30 }),
      closeCircle: no('circle_not_empty'),
    })
    expect(await flow.remove()).toBe(false)
    expect(flow.now()).toMatchObject({ needs: 'name_and_proof', trouble: 'has_something', isWorking: false })
    answers.closeCircle = done
    expect(await flow.remove({ name: ' Raman family ', password: 'murukku' })).toBe(true)
    const input = { circleId: 'raman', name: 'Raman family', proof: { password: 'murukku' } }
    expect(sent().at(-1)).toEqual({ name: 'closeCircle', input })
  })

  it('sends nothing with another name, so that no guess is counted', async () => {
    const { flow, sent, asks } = await opened()
    for (const typed of [undefined, { name: 'raman family', password: 'murukku' }, { name: '' }]) {
      expect(await flow.remove(typed)).toBe(false)
      expect(flow.now()).toMatchObject({ show: 'ask', trouble: 'name' })
    }
    expect(sent()).toEqual([])
    expect(asks).not.toHaveBeenCalled()
  })

  it('lets the phone prove it where there is no password', async () => {
    const { flow, sent, asked } = await opened({ seeWaysIn: yes({ hasPassword: false }) })
    expect(flow.now()).toMatchObject({ provesBy: 'passkey' })
    expect(await flow.remove({ name: 'Raman family' })).toBe(true)
    expect(asked).toContainEqual({ name: 'startProof', input: { for: 'close_circle' } })
    expect(sent()[0]?.input).toMatchObject({ proof: { passkey: { id: 'key' } } })
  })

  it('says why it didn’t work, and stays there', async () => {
    const without = await opened({ seeWaysIn: yes({ hasPassword: false }) }, () => Promise.reject(new Error('No')))
    expect(await without.flow.remove({ name: 'Raman family' })).toBe(false)
    expect(without.flow.now()).toMatchObject({ trouble: 'no_passkey' })
    expect(without.sent()).toEqual([])
    for (const [error, trouble] of [
      ['wrong_credentials', 'wrong'],
      ['too_many_tries', 'too_many_tries'],
      ['not_found', 'not_found'],
    ] as const) {
      const { flow } = await opened({ closeCircle: no(error) })
      expect(await flow.remove({ name: 'Raman family', password: 'murukku' })).toBe(false)
      expect(flow.now()).toMatchObject({ show: 'ask', trouble, isWorking: false })
    }
  })

  it.each([true, false])(
    'says when the answer got lost, and looks first when asked again (deleted: %s)',
    async (is) => {
      const { flow, answers, sent } = await opened({ closeCircle: no('offline') })
      const typed = { name: 'Raman family', password: 'murukku' }
      expect(await flow.remove(typed)).toBe(false)
      expect(flow.now()).toMatchObject({ show: 'ask', trouble: 'not_known' })
      // Still nobody there, so it is as unknown as before, and is not sent again.
      expect(await flow.remove(typed)).toBe(false)
      expect(flow.now()).toMatchObject({ show: 'ask', trouble: 'not_known' })
      answers.seeClosedCircles = is ? list(RAMAN) : list()
      answers.closeCircle = is ? no('not_found') : done
      expect(await flow.remove(typed)).toBe(true)
      expect(flow.now()).toEqual({ show: 'deleted', name: 'Raman family' })
      expect(sent()).toHaveLength(is ? 1 : 2)
    },
  )

  it('says so when they were signed out before it could look', async () => {
    const { flow, answers } = await opened({ closeCircle: no('offline') })
    await flow.remove({ name: 'Raman family', password: 'murukku' })
    answers.seeClosedCircles = no('sign_in_required')
    expect(await flow.remove({ name: 'Raman family', password: 'murukku' })).toBe(false)
    expect(flow.now()).toMatchObject({ trouble: 'signed_out' })
  })

  it('finds out by itself, once the page looks again', async () => {
    const { flow, answers } = await opened({ closeCircle: no('offline') })
    await flow.remove({ name: 'Raman family', password: 'murukku' })
    Object.assign(answers, { seeClosedCircles: list(RAMAN), seeCircle: no('not_found') })
    await flow.open()
    expect(flow.now()).toEqual({ show: 'deleted', name: 'Raman family' })
  })

  it('nothing has changed when the proof was never asked for', async () => {
    const { flow, sent } = await opened({ seeWaysIn: yes({ hasPassword: false }), startProof: no('offline') })
    expect(await flow.remove({ name: 'Raman family' })).toBe(false)
    expect(flow.now()).toMatchObject({ trouble: 'offline' })
    expect(sent()).toEqual([])
  })
})

describe('deleted circles', () => {
  const page = async (answers: object = {}) => {
    const backend = scripted({ seeClosedCircles: list(RAMAN), bringCircleBack: done, ...answers })
    const flow = createDeletedCircles(backend.call)
    await flow.open()
    return { ...backend, flow }
  }

  it('can be brought back, and are then no longer listed', async () => {
    const { flow, answers, asked } = await page()
    expect(flow.now()).toMatchObject({ show: 'ready', data: { circles: [RAMAN], did: null } })
    answers.seeClosedCircles = list()
    expect(await flow.bringBack('raman' as never)).toBe(true)
    expect(asked).toContainEqual({ name: 'bringCircleBack', input: { circleId: 'raman' } })
    const did = { id: 'raman', name: 'Raman family', is: 'back' }
    expect(flow.now()).toMatchObject({ show: 'ready', data: { circles: [], did } })
  })

  it('stay listed when somebody is in too many, and say so', async () => {
    const { flow } = await page({ bringCircleBack: no('too_many_circles') })
    expect(await flow.bringBack('raman' as never)).toBe(false)
    expect(flow.now()).toMatchObject({ data: { circles: [RAMAN], did: { is: 'too_many_circles' } } })
  })

  it('say when the answer got lost, and that it is back once it turns out to be', async () => {
    const { flow, answers } = await page({ bringCircleBack: no('offline') })
    expect(await flow.bringBack('raman' as never)).toBe(false)
    expect(flow.now()).toMatchObject({ data: { did: { is: 'not_known' } } })
    Object.assign(answers, { bringCircleBack: no('not_found'), seeCircle: yes({ id: 'raman' }) })
    expect(await flow.bringBack('raman' as never)).toBe(true)
    expect(flow.now()).toMatchObject({ data: { did: { is: 'back' } } })
  })

  it('that can’t be brought back any more say so', async () => {
    const { flow } = await page({ bringCircleBack: no('not_found'), seeCircle: yes({ id: 'raman' }) })
    expect(await flow.bringBack('raman' as never)).toBe(false)
    expect(flow.now()).toMatchObject({ data: { did: { is: 'not_found' } } })
  })
})
