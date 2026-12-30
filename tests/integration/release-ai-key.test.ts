import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const SCRIPT = fileURLToPath(new URL('../../scripts/release/ai-key.js', import.meta.url))
const KEY = 'sk_made_up_key'

/** The script of Deploy, with a made-up Sarvam that gives this answer. */
function asks(status: number, body: string) {
  const answer = `globalThis.fetch = async () => new Response(${JSON.stringify(body)}, { status: ${String(status)} })`
  const env = { PATH: process.env.PATH, SARVAM_API_KEY: KEY }
  const done = spawnSync(process.execPath, [`--import=data:text/javascript,${encodeURIComponent(answer)}`, SCRIPT], {
    env,
    encoding: 'utf8',
  })
  return { code: done.status, said: done.stdout + done.stderr }
}
const refusal = (code: unknown) => JSON.stringify({ error: { code, message: `Not good: ${KEY}`, request_id: 'x1' } })

it('says how Sarvam refused the key, in its own word for it', () => {
  const { code, said } = asks(403, refusal('invalid_api_key_error'))
  expect(code).toBe(1)
  expect(said).toContain('Sarvam refused the key (403, invalid_api_key_error).')
  expect(said).not.toMatch(/sk_|Not good|x1/)
})

it.each<[string, string]>([
  ['another word', refusal('another_error')],
  ['in other letters', refusal('INVALID_API_KEY_ERROR')],
  ['inside a longer word', refusal('an_invalid_api_key_error')],
  ['a sentence', refusal('Not good at all')],
  ['no word', refusal(7)],
  ['a list', refusal(['invalid_api_key_error'])],
  ['nothing', refusal(undefined)],
  ['no JSON', `<p>${KEY}</p>`],
  ['only null', 'null'],
])('says only the number when it isn’t a word that we know: %s', (_what, body) => {
  const { code, said } = asks(401, body)
  expect(code).toBe(1)
  expect(said).toContain('Sarvam refused the key (401).')
  expect(said).not.toMatch(/made_up|good|error/i)
})

it.each([404, 429, 500])('is not stopped by %i, which is no refusal of the key', (status) => {
  expect(asks(status, refusal('anything'))).toEqual({ code: 0, said: 'Sarvam didn’t refuse the key.\n' })
})
