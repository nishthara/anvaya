import { expect, it } from 'vitest'
import { arjunStartsACircle, must } from '../support/people'
import { createPost, writes } from '../support/timelines'
import { fitsLargeLetters } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('circles-years')
const WAITS = { timeout: 10_000 }

it("Arjun finds a year in the circle's timeline, and comes back to everything", async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  await writes(call, 'The mango tree is in flower', [circle])
  const wedding = { text: 'Amma and Appa got married', happened: { year: 1968, month: 9, day: 12 } }
  must(await createPost(call, { ...wedding, mediaIds: [], circleIds: [circle.id] }))
  const text = async () => String(await arjun.tab.run('document.querySelector("main").innerText'))
  const cards = () => arjun.tab.run(`document.querySelectorAll('[data-step="circle.card"]').length`)
  const looksFor = async (year: string) => {
    await arjun.sees('timeline.year')
    await arjun.taps('timeline.year')
    // Over what is there, as with a finger. Emptied from outside, the page puts the old year back when it draws again.
    await arjun.tab.run(`document.querySelector('[data-step="timeline.year"]').select()`)
    await arjun.tab.ask('Input.insertText', { text: year })
    expect(await arjun.reads('timeline.year')).toBe(year)
    await arjun.taps('timeline.go')
    await expect.poll(() => arjun.says('timeline.found'), WAITS).toContain(year)
  }

  await signsIn({ origin, arjun })
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.sees('circle.card')
  expect(await cards()).toBe(2)
  await arjun.taps('timeline.find')
  await arjun.sees('timeline.year')
  await told('Arjun', 'looks for a year in the circle')
  await fitsLargeLetters(arjun)
  await looksFor('1968')
  await expect.poll(cards, WAITS).toBe(1)
  expect(await text()).toContain('married')
  expect(await text()).not.toContain('mango')
  await told('Arjun', 'has found the wedding')

  await arjun.taps('timeline.find')
  await looksFor('1950')
  await expect.poll(text, WAITS).toContain('Nothing has a date in it')
  await told('Arjun', 'finds nothing in 1950')
  await arjun.taps('timeline.all')
  await expect.poll(cards, WAITS).toBe(2)
}, 120_000)
