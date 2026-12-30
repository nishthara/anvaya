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

it('looks once more when a long look ends after the time, and then no more', async () => {
  let looks = 0
  const look = async () => {
    looks += 1
    await sleep(150)
    throw new Error('Somebody sees too much')
  }
  await expect(patiently(look, PATIENCE)).rejects.toThrow('Somebody sees too much')
  expect(looks).toBe(2)
})

it('sees what came during a long look', async () => {
  let isThere = false
  const look = async () => {
    const seen = isThere
    await sleep(150)
    isThere = true
    if (!seen) throw new Error('Not yet')
    return 'here'
  }
  await expect(patiently(look, PATIENCE)).resolves.toBe('here')
})
