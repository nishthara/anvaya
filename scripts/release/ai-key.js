import process from 'node:process'
import { say, stop } from '../cloudflare.js'

/**
 * Whether Sarvam takes our key, before anything goes live with it. It asks for something that isn't there, so it costs
 * nothing. Only a clear refusal stops it: a limit, or no answer at all, says nothing about the key.
 */
const NOTHING = 'https://api.sarvam.ai/v2/dictate/jobs/00000000-0000-4000-8000-000000000000'
const PATIENCE_MS = 30_000

/** What its documentation says of a key that it doesn't take. */
const KNOWN = ['invalid_api_key_error']

const answer = await fetch(NOTHING, {
  headers: { 'api-subscription-key': process.env.SARVAM_API_KEY ?? '' },
  redirect: 'error',
  signal: AbortSignal.timeout(PATIENCE_MS),
}).catch(() => null)
if (answer?.status === 401 || answer?.status === 403) {
  const how = [answer.status, await wordIn(answer)].filter(Boolean).join(', ')
  stop(`Sarvam refused the key (${how}). Copy SARVAM_API_KEY again. Without it nobody could share anything.`)
}
say(answer === null ? 'Sarvam didn’t answer, which says nothing about the key.' : 'Sarvam didn’t refuse the key.')

/** One of the words that we know, or nothing. @param {Response} answer */
async function wordIn(answer) {
  const said = (await answer.json().catch(() => null))?.error?.code
  return KNOWN.find((word) => word === said)
}
