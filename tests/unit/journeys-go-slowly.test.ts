import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPace, hasPasswordChecked } from '../journeys/support/slowly'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** As Supabase counts. It begins with none, after setting up has used them. */
function createLimit() {
  let [left, at] = [0, performance.now()]
  return () => {
    left = Math.min(30, left + (performance.now() - at) / 2000)
    at = performance.now()
    left -= 1
    return left >= 0
  }
}

it('is never one too many, however many ask at once and after a long rest', async () => {
  const [takes, isLetThrough] = [createPace(), createLimit()]
  const were: boolean[] = []
  const ask = async () => {
    await takes()
    were.push(isLetThrough())
  }
  const all = Array.from({ length: 60 }, ask)
  await vi.advanceTimersByTimeAsync(60 * 2100)
  await Promise.all(all)
  await vi.advanceTimersByTimeAsync(10 * 60_000)
  const later = Array.from({ length: 60 }, ask)
  await vi.advanceTimersByTimeAsync(0)
  // Some were saved meanwhile, so these don't wait.
  expect(were.length).toBeGreaterThan(75)
  await vi.advanceTimersByTimeAsync(60 * 2100)
  await Promise.all(later)
  expect(were).toHaveLength(120)
  expect(were).not.toContain(false)
})

it('only waits where a password is checked', () => {
  const password = 'mangoes'
  expect(hasPasswordChecked('/api/v1/sessions', JSON.stringify({ email: 'a@b.invalid', password }))).toBe(true)
  expect(hasPasswordChecked('/api/v1/me/closure', JSON.stringify({ proof: { password } }))).toBe(true)
  expect(hasPasswordChecked('/api/v1/accounts', JSON.stringify({ email: 'a@b.invalid', password }))).toBe(false)
  expect(hasPasswordChecked('/api/v1/invitation/accounts', JSON.stringify({ password }))).toBe(false)
  expect(hasPasswordChecked('/api/v1/posts', JSON.stringify({ text: 'a password' }))).toBe(false)
  expect(hasPasswordChecked('/api/v1/me', null)).toBe(false)
})
