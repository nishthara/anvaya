import { expect, it } from 'vitest'
import { writes } from '../support/timelines'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('after replying')

/** How far down the page is, in each picture of it where the post can be tapped. */
const WATCHES = `(() => {
  const heights = (window.heights = new Set())
  const look = () => {
    requestAnimationFrame(look)
    const inTheMiddle = document.elementFromPoint(innerWidth / 2, innerHeight / 2)
    const isCovered = inTheMiddle?.closest('[data-step="replies.coming"]')
    if (document.querySelector('[data-step="thing.words"]') && !isCovered) heights.add(Math.round(scrollY))
  }
  look()
})()`

const STORY = Array.from({ length: 30 }, (_, line) => `Line ${String(line)} about the old house.`).join('\n\n')

it('once a reply is sent, the page opens where the reply stands, and stays there', async () => {
  const play = played()
  const { origin, arjun } = play
  const { call, circle } = await arjunAndPaati(play)
  await arjun.open(`${origin}/posts/${await writes(call, STORY, [circle])}?in=${circle.id}`)
  await arjun.taps('replies.reply')
  await arjun.taps('reply.way-write')
  await arjun.types('reply.words', 'I climbed that tree')
  await arjun.tab.run(WATCHES)
  await arjun.taps('reply.send')
  await arjun.sees('replies.one', 'I climbed that tree')
  await expect.poll(() => arjun.tab.run('scrollY > 500')).toBe(true)
  expect(await arjun.tab.run('new Promise((done) => setTimeout(() => done(heights.size), 1000))')).toBe(1)
}, 120_000)
