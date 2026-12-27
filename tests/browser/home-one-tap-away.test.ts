import { expect, it, vi } from 'vitest'
import { writeToAll } from '../support/letters'
import { createMemory } from '../support/memories'
import { ARJUN, must } from '../support/people'
import { writes } from '../support/timelines'
import { signsInWith } from './support/family'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

// Only this design names on home everything that is new.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('home-taps')
const PATIENT = { timeout: 15_000 }

it('what came in a circle is one tap away from home', async () => {
  const play = played()
  const { origin, other: phone } = play
  const { arjun, circle } = await paatiAtHome(play)
  await writes(arjun, 'Rain in Chennai today', [circle])
  must(await createMemory(arjun, { title: 'The well', circleIds: [circle.id] }))
  must(await writeToAll(arjun, circle, 'We meet at Pongal'))
  for (const [step, words] of [
    ['home.new-letter', 'We meet at Pongal'],
    ['home.new-memory', 'The well'],
    ['home.new-post', 'Rain in Chennai today'],
  ] as const) {
    await phone.open(`${origin}/`)
    expect(await phone.says(step)).toContain(circle.name)
    await phone.taps(step)
    await expect.poll(() => phone.tab.run('document.body.innerText'), PATIENT).toContain(words)
  }
})

it('somebody without a circle finds the button to share on home, and nothing is chosen for them', async () => {
  const { origin, local, arjun: phone } = played()
  must(await local.browser()('signUp', { ...ARJUN, name: 'Meera', email: 'meera@example.com' }))
  await signsInWith(phone, origin, 'meera@example.com', ARJUN.password)
  expect(await phone.hasInSight('home.share')).toBe('all')
  await phone.taps('home.share')
  expect(await phone.tab.run('location.pathname + location.search')).toBe('/post')
})
