import { setTimeout as sleep } from 'node:timers/promises'
import { expect, it } from 'vitest'
import { patiently } from '../journeys/support/patiently'

const PATIENCE = { forMs: 100, everyMs: 10 }

it('looks until it is there', async () => {
  let looks = 0
  const look = () => ((looks += 1) < 4 ? Promise.reject(new Error('Not yet')) : Promise.resolve('here'))
  await expect(patiently(look, PATIENCE)).resolves.toBe('here')
  expect(looks).toBe(4)
})

it('lets one long look end', async () => {
  await expect(patiently(() => sleep(300, 'here'), PATIENCE)).resolves.toBe('here')
})

it('says what was wrong when it never comes', async () => {
  let looks = 0
  const look = () => Promise.reject(new Error(`Not there, look ${String((looks += 1))}`))
  await expect(patiently(look, PATIENCE)).rejects.toThrow(/^Not there, look \d+$/)
  expect(looks).toBeGreaterThan(1)
})

it('doesn’t begin again after a long look that found it wrong', async () => {
  let looks = 0
  const look = async () => {
    looks += 1
    await sleep(150)
    throw new Error('Somebody sees too much')
  }
  await expect(patiently(look, PATIENCE)).rejects.toThrow('Somebody sees too much')
  expect(looks).toBe(1)
})
