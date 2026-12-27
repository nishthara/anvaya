import { beforeAll, expect, it } from 'vitest'
import { createMemory, put } from '../support/memories'
import { must } from '../support/people'
import { writes } from '../support/timelines'
import { asks, says } from '../support/gatherings'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('memory-changed')

/** A real picture, made by the browser itself, and chosen as from the phone. */
const CHOOSES = `(async () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 300 })
  const paint = canvas.getContext('2d')
  paint.fillStyle = '#999'
  paint.fillRect(0, 0, 400, 300)
  const picture = await new Promise((done) => canvas.toBlob(done, 'image/jpeg'))
  const chosen = new DataTransfer()
  chosen.items.add(new File([picture], 'mango.jpg', { type: 'image/jpeg' }))
  const field = document.querySelector('[data-step="post.choose-picture"]')
  field.files = chosen.files
  field.dispatchEvent(new Event('change', { bubbles: true }))
})()`

let family: Awaited<ReturnType<typeof arjunAndPaati>>
beforeAll(async () => {
  family = await arjunAndPaati(played())
}, 90_000)

it('Arjun corrects a memory that Paati has, adds a picture and takes a post out of it', async () => {
  const { origin, arjun, other: paati, told } = played()
  const { call, circle } = family
  const post = await writes(call, 'We forgot the towels', [circle])
  // Shared from the start, so that it needn't wait before others see it.
  const about = { title: 'The beech', text: 'We swam', things: [put('post', post)], circleIds: [circle.id] }
  const { id } = must(await createMemory(call, about))
  const writesYear = async (year: string) => {
    await arjun.taps('memory.year')
    await arjun.tab.run(`document.querySelector('[data-step="memory.year"]').select()`)
    await arjun.tab.ask('Input.insertText', { text: year })
  }
  const all = (phone: typeof arjun) => phone.tab.run('document.body.innerText')

  await paati.open(`${origin}/memories/${id}`)
  await expect.poll(() => all(paati), { timeout: 10_000 }).toContain('The beech')
  expect(await paati.isThere('thing.change')).toBe(false)
  expect(await all(paati)).not.toContain('Changed since')

  await arjun.open(`${origin}/memories/${id}`)
  await arjun.taps('thing.change')
  await arjun.sees('memory.who')
  expect(await arjun.says('memory.who')).toContain(circle.name)
  await told('Arjun', 'changes a memory, and reads who has it')
  await arjun.types('memory.words', ' until noon')
  await writesYear('2062')
  expect(await all(arjun)).toContain('That is still to come.')
  expect(await arjun.tab.run(`document.querySelector('[data-step="memory.save"]').disabled`)).toBe(true)
  await told('Arjun', 'reads that this year is still to come')
  await writesYear('1962')
  expect(await all(arjun)).not.toContain('That is still to come.')
  await arjun.tab.run(CHOOSES)
  await arjun.sees('post.file')
  await arjun.taps('memory.take-out')
  await told('Arjun', 'has added a picture and removed a post')
  await fitsLargeLetters(arjun)
  await arjun.taps('memory.save')
  await arjun.sees('thing.file')
  expect(await all(arjun)).toContain('until noon')
  expect(await all(arjun)).not.toContain('We forgot the towels')
  await told('Arjun', 'has changed it')

  // The old one goes at once, and the new one comes when she wants it, so that nothing moves under her finger.
  await expect.poll(() => all(paati), { timeout: 20_000 }).toContain('This has changed')
  expect(await all(paati)).not.toContain('We forgot the towels')
  await paati.taps('thing.show-it')
  await expect.poll(() => all(paati)).toContain('until noon')
  expect(await all(paati)).toContain('Changed since')
  await told('Kamala', 'reads that it has changed')
}, 120_000)

it('Arjun puts a story of Paati and a post into memories of his own', async () => {
  const { origin, arjun, told } = played()
  const { call, circle, paati } = family
  const { id } = must(await paati('seeProfile', {}))
  const { thread } = must(await asks(call, circle, { id }, 'Which bus did you take to school?'))
  const { id: turnId } = await says(paati, thread.id, 'The number 12, and it was always late.')
  must(await call('confirmSpeaker', { turnId }))
  const post = await writes(call, 'The bus stop is gone', [circle])

  await arjun.open(`${origin}/threads/${thread.id}`)
  await arjun.taps('memory.put')
  await arjun.sees('memory.title')
  await told('Arjun', 'chooses a memory for a story')
  await fitsLargeLetters(arjun)
  await arjun.types('memory.title', 'Paati and the bus')
  await arjun.taps('memory.keep')
  await arjun.taps('memory.see')
  await expect.poll(() => arjun.tab.run('document.body.innerText')).toContain('Paati and the bus')
  await told('Arjun', 'has it in a new memory')

  await arjun.open(`${origin}/posts/${post}`)
  await arjun.taps('memory.put')
  await arjun.sees('memory.into')
  await arjun.taps('memory.into')
  await arjun.taps('memory.see')
  await expect.poll(() => arjun.tab.run('document.body.innerText')).toContain('The bus stop is gone')
  expect(await arjun.tab.run('document.body.innerText')).toContain('A conversation. Open it to listen.')
}, 120_000)
