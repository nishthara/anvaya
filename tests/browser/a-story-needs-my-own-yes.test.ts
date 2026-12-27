import { expect, it } from 'vitest'
import { asks, says } from '../support/gatherings'
import { must } from '../support/people'
import { readingsIn } from '../support/readings'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('my-own-yes')

/** Whoever taps before the page has heard what was read already gets the one choice there is first. So they take it. */
async function hasItRead(phone: ReturnType<typeof played>['arjun'], ends: string): Promise<void> {
  await phone.taps('story.read')
  const next = () =>
    phone.tab.run(`(() => {
      if (document.querySelector('[data-step="${ends}"]')) return 'ended'
      return document.querySelector('[data-step="story.read-standard"]:enabled') ? 'choice' : 'waiting'
    })()`)
  await expect.poll(next, { timeout: 10_000 }).not.toBe('waiting')
  if ((await next()) === 'choice') await phone.taps('story.read-standard')
  await phone.sees(ends)
}

it('tells only Paati that her story needs her yes to AI, and Arjun nothing about it', async () => {
  const all = played()
  const { origin, arjun, other: paati, told } = all
  const { call, circle, paati: paatis } = await arjunAndPaati(all)
  const { id } = must(await paatis('seeProfile', {}))
  const { thread } = must(await asks(call, circle, { id }, 'What was it like after the rain?'))
  await says(paatis, thread.id, 'It rained all night.')
  const story = `${origin}/threads/${thread.id}`

  await arjun.open(story)
  await hasItRead(arjun, 'story.trouble')
  expect(await arjun.says('story.trouble')).toBe("This story can't be read aloud.")
  expect(await arjun.isThere('story.say-yes')).toBe(false)
  await told('Arjun', 'only reads that it can’t be read aloud')

  await paati.open(story)
  await hasItRead(paati, 'story.say-yes')
  expect(await paati.says('story.trouble')).toBe('To have this read aloud, say yes to AI first.')
  await told('Kamala', 'reads that her own yes is missing')
  await fitsLargeLetters(paati)
  await paati.taps('story.say-yes')
  await paati.taps('me.ai-yes')
  await expect
    .poll(async () => must(await paatis('seeConsents', {})).items)
    .toContainEqual(expect.objectContaining({ kind: 'ai_processing', granted: true }))
  expect(await readingsIn(call, circle)).toEqual([])

  await paati.open(story)
  await hasItRead(paati, 'aloud.play')
}, 90_000)
