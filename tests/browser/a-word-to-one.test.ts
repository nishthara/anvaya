import { expect, it } from 'vitest'
import { ask, must, QUESTION } from '../support/people'
import { BAD } from '../support/safety'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('to-one')

it('Arjun says something only to Paati about her story, and she deletes it for everybody', async () => {
  const play = played()
  const { origin, arjun, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const her = must(await paatiCall('seeProfile', {}))
  const asked = must(
    await ask(call, { circleId: circle.id, tellerId: her.id, question: QUESTION, withoutJoining: false }),
  )
  const threadId = asked.thread.id
  must(await paatiCall('reply', { threadId, said: { kind: 'text', text: 'You hid under the mango tree.' } }))

  // Only she can delete it, and the question waits for her again.
  await arjun.open(`${origin}/threads/${threadId}`)
  await arjun.sees('listen.yes-its-them')
  expect(await arjun.isThere('say-to.open')).toBe(false)
  expect(await arjun.isThere('mine.delete')).toBe(false)
  await arjun.taps('listen.yes-its-them')

  // Only she hears what he says about it.
  await arjun.taps('say-to.open')
  await arjun.sees('say-to.record')
  await told('Arjun', 'says something only to Kamala')
  await fitsLargeLetters(arjun)
  await arjun.taps('say-to.write')
  await arjun.types('say-to.words', 'Thank you, Paati')
  await arjun.taps('say-to.send')
  await arjun.sees('say-to.back')
  await told('Arjun', 'has said it')
  await arjun.taps('say-to.back')
  await expect.poll(() => arjun.tab.run('document.body.innerText')).toContain('Thank you, Paati')
  // What isn't found fine reaches nobody, and the page never says that it did.
  await arjun.taps('say-to.open')
  await arjun.taps('say-to.write')
  await arjun.types('say-to.words', `Not this ${BAD}`)
  await arjun.taps('say-to.send')
  await arjun.sees('say-to.back')
  expect(await arjun.tab.run(`document.querySelector('h1').textContent`)).toBe('Only you see it for now')
  await paati.open(`${origin}/threads/${threadId}`)
  await paati.sees('mine.delete')
  await expect.poll(() => paati.tab.run('document.body.innerText')).toContain('Thank you, Paati')
  expect(await paati.tab.run('document.body.innerText')).not.toContain('Not this')
  await paati.taps('mine.delete')
  await told('Kamala', 'is asked whether to delete it for everybody')
  await paati.taps('mine.yes-delete')
  expect(await paati.says('mine.deleted')).toBe('It is deleted.')
  await told('Kamala', 'has deleted her story')
  const kinds = must(await call('seeThread', { threadId })).turns.map(({ kind }) => kind)
  expect(kinds).toEqual(['question', 'reply', 'reply'])
}, 180_000)
