import { expect, it, vi } from 'vitest'
import { asks, says } from '../support/gatherings'
import { must } from '../support/people'
import { mark } from '../support/safety'
import { createPost } from '../support/timelines'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('lamp hard day')
const FIGURES = `[...document.querySelectorAll('main .drawn, main .lit')]
  .filter((one) => one.checkVisibility({ visibilityProperty: true })).length`
const TITLE = `getComputedStyle(document.querySelector('main h1')).fontFamily`

it('whoever has a hard day sees whom to call, and no figure or big letters beside it', async () => {
  const play = played()
  const { origin, other, told } = play
  const { call, circle, paati } = await arjunAndPaati(play)
  const her = must(await paati('seeProfile', {}))
  const { thread } = must(await asks(call, circle, her, 'How are you today?'))
  must(await createPost(paati, { text: 'The mango tree', circleIds: [circle.id] }))

  // On other pages they are there.
  await other.open(`${origin}/circles/${circle.id}`)
  await other.sees('circle.card')
  expect(await other.tab.run(FIGURES)).toBeGreaterThan(0)
  expect(await other.tab.run(TITLE)).toContain('Capitals')

  await says(paati, thread.id, `Today is a hard day for me. ${mark('self_harm', 0.9)}`)
  await other.open(`${origin}/threads/${thread.id}`)
  await other.sees('check.help')
  await told('Kamala', 'has a hard day and sees whom to call')
  expect(await other.tab.run(FIGURES)).toBe(0)
  expect(await other.tab.run(TITLE)).not.toContain('Capitals')
}, 90_000)
