import { expect, it } from 'vitest'
import { arjunStartsACircle, must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { asksAnswersListens } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('our-words')

it('Arjun taps a word of Appa’s story, keeps it, and finds it among the words of the family', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)

  await asksAnswersListens({ origin, arjun, appa, told: () => Promise.resolve() })
  await arjun.open(`${origin}/circles/${circle.id}/words`)
  await expect.poll(() => arjun.tab.run('document.body.innerText')).toContain('No words yet')

  const [thread] = must(await call('seeThreads', { circleId: circle.id })).items
  await arjun.open(`${origin}/threads/${String(thread?.id)}`)
  await arjun.sees('words.word')
  await arjun.taps('words.word')
  await arjun.sees('words.card')
  await told('Arjun', 'taps a word')
  await fitsLargeLetters(arjun)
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
  await arjun.taps('words.let-go')
  await expect.poll(() => arjun.isThere('words.one')).toBe(false)
}, 180_000)
