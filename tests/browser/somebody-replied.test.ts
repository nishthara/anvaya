import { expect, it } from 'vitest'
import { must } from '../support/people'
import { sendReply, under } from '../support/replies'
import { writes } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'
import type { Played } from './support/two-phones'

const played = playsWithTwoPhones('somebody replied')

const text = async ({ tab }: Played['arjun']) => String(await tab.run('document.body.innerText'))
const IS_IN_SIGHT = `(() => {
  const { top, bottom } = document.querySelector('[data-step="replies.one"]').getBoundingClientRect()
  return top >= 0 && bottom <= innerHeight && scrollY > 500
})()`

it('Arjun reads at home that somebody replied, and one tap leads to the reply', async () => {
  const play = played()
  const { origin, arjun, told } = play
  const { call, circle, paati } = await arjunAndPaati(play)
  const story = Array.from({ length: 30 }, (_, line) => `Line ${String(line)} about the old house.`).join('\n\n')
  const post = await writes(call, story, [circle])
  await writes(call, 'The gate', [circle])
  must(await sendReply(paati, circle, under('post', post), { text: 'I climbed that tree' }))

  await arjun.open(origin)
  await expect.poll(() => arjun.isThere('home.new-reply'), { timeout: 20_000 }).toBe(true)
  expect(await arjun.says('home.new-reply')).toMatch(/replied/u)
  expect(await text(arjun)).not.toContain('I climbed')
  await told('Arjun', 'reads at home that somebody replied')
  await arjun.taps('home.new-reply')
  await arjun.sees('replies.one', 'I climbed that tree')
  await expect.poll(() => arjun.tab.run(IS_IN_SIGHT)).toBe(true)
  await told('Arjun', 'is where the reply stands')

  await arjun.open(origin)
  await arjun.sees('home.share')
  await expect.poll(() => arjun.isThere('home.new-reply')).toBe(false)
  await arjun.open(`${origin}/circles/${circle.id}`)
  // It came up above the gate, and says why.
  expect(await arjun.says('circle.card')).toMatch(/old house[\s\S]*replied/u)
  await told('Arjun', 'finds it first in the circle')
  await fitsLargeLetters(arjun)
}, 120_000)
