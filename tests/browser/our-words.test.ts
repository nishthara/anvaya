import { expect, it } from 'vitest'
import { arjunStartsACircle, must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { asksAnswersListens } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('our-words')

const LOOKS = { timeout: 10_000 }
/** A phone that plays only right after a tap, and one where the sound never comes. */
const REFUSES = `HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('No', 'NotAllowedError')); 0`
const NEVER_BEGINS = `HTMLMediaElement.prototype.play = () => new Promise(() => {}); 0`
const BUTTON = `document.querySelector('[data-step="words.one"] button[aria-label]')`
const PRESS = `${BUTTON}.click()`
const LABEL = `${BUTTON}.getAttribute('aria-label')`

it('Arjun taps a word of Appa’s story, keeps it, and finds it among the words of the family', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)

  await asksAnswersListens({ origin, arjun, appa, told: () => Promise.resolve() })
  await arjun.open(`${origin}/circles/${circle.id}/words`)
  await expect.poll(() => arjun.tab.run('document.body.innerText'), LOOKS).toContain('No words yet')

  const [thread] = must(await call('seeThreads', { circleId: circle.id })).items
  const threadId = thread?.id as never
  const written = async () =>
    must(await call('seeThread', { threadId })).turns.map((turn) => turn.understanding?.status)
  await expect.poll(written, LOOKS).toContain('ready')
  await arjun.open(`${origin}/threads/${String(threadId)}`)
  await arjun.sees('words.word')
  await arjun.taps('words.word')
  await arjun.sees('words.card')
  await told('Arjun', 'taps a word')
  await fitsLargeLetters(arjun)
  await arjun.tab.run(REFUSES)
  await arjun.taps('words.hear')
  await expect.poll(() => arjun.says('words.card'), LOOKS).toContain('Tap once more to listen')
  await told('Arjun', 'is told to tap once more')
  await arjun.taps('words.keep')
  await arjun.sees('words.kept')
  await told('Arjun', 'has kept it')
  const [kept] = must(await call('ourWords', { circleId: circle.id })).items
  expect(kept).toMatchObject({ mine: true })

  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.taps('words.open')
  await arjun.sees('words.one')
  expect(await arjun.says('words.one')).toContain(String(kept?.text))
  await told('Arjun', 'finds it among our words')
  await arjun.tab.run(NEVER_BEGINS)
  await arjun.tab.run(PRESS)
  await expect.poll(() => arjun.tab.run(LABEL), LOOKS).toBe('Stop')
  await arjun.tab.run(PRESS)
  await expect.poll(() => arjun.tab.run(LABEL), LOOKS).not.toBe('Stop')
  await arjun.taps('words.let-go')
  await expect.poll(() => arjun.isThere('words.one'), LOOKS).toBe(false)
}, 180_000)
