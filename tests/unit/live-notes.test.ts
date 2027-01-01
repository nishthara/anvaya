import { generateKeyPairSync } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { lock, unlock } from '../../scripts/live-notes.js'

const pair = () =>
  generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })
const NOTES = ['asked  0123456789 (97): 485 times', ...Array.from({ length: 300 }, (_, i) => `pool   ${String(i)} s`)]

it('locks the notes so that only the owners’ key opens them, also out of GitHub’s log', () => {
  const { publicKey, privateKey } = pair()
  const lines = lock(NOTES, publicKey)
  const log = ['base   1 s', ...lines, 'LEFT   locked doors'].map((line) => `2027-01-01T08:00:00.0000000Z ${line}`)
  expect(unlock(log.join('\n'), privateKey)).toEqual(NOTES)
  expect(unlock(log.join('\r\n'), privateKey)).toEqual(NOTES)
  expect(() => unlock(log.join('\n'), pair().privateKey)).toThrow()
})

it('shows nothing of them, and is never the same twice', () => {
  const { publicKey } = pair()
  const [one, other] = [lock(NOTES, publicKey), lock(NOTES, publicKey)]
  expect(one).not.toEqual(other)
  for (const line of one) expect(line).toMatch(/^locked [A-Za-z0-9+/=]{1,200}$/)
  const shown = Buffer.from(one.map((line) => line.slice(7)).join(''), 'base64').toString('latin1')
  for (const word of ['asked', '0123456789', '485']) expect(shown).not.toContain(word)
})

it('opens nothing that was changed or broke off', () => {
  const { publicKey, privateKey } = pair()
  const lines = lock(NOTES, publicKey)
  expect(() => unlock(lines.slice(0, -1).join('\n'), privateKey)).toThrow()
  expect(() => unlock('nothing here', privateKey)).toThrow()
})

it('has in the repository only the key that locks', async () => {
  const key = await readFile(new URL('../../scripts/live-notes.pem', import.meta.url), 'utf8')
  expect(key).toMatch(/^-----BEGIN PUBLIC KEY-----\n/)
  expect(key).not.toContain('PRIVATE')
  expect(lock(NOTES, key).length).toBeGreaterThan(3)
})
