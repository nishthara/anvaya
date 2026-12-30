import { expect, it, vi } from 'vitest'
import { must } from '../support/people'
import { writes } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'
import type { Played } from './support/two-phones'

// Tamil too, which nobody has read yet.
vi.stubEnv('UNCHECKED_LANGUAGES', '')
const played = playsWithTwoPhones('replies in two circles')

type Phone = Played['arjun']
const text = async ({ tab }: Phone) => String(await tab.run('document.body.innerText'))
const AS_FAST = { latency: 0, downloadThroughput: -1, uploadThroughput: -1 }
const isOffline = ({ tab }: Phone, offline: boolean) =>
  tab.ask('Network.emulateNetworkConditions', { offline, ...AS_FAST })
const KEYS = { Tab: { windowsVirtualKeyCode: 9 }, Enter: { windowsVirtualKeyCode: 13, text: '\r' } }
async function presses({ tab }: Phone, key: keyof typeof KEYS) {
  const of = { key, code: key, ...KEYS[key] }
  await tab.ask('Input.dispatchKeyEvent', { type: 'keyDown', ...of })
  await tab.ask('Input.dispatchKeyEvent', { type: 'keyUp', ...of })
}
const isAt = async ({ tab }: Phone) => String(await tab.run('document.activeElement.dataset.step'))
/** As somebody without a mouse does. */
async function goesTo(phone: Phone, step: string) {
  await phone.sees(step)
  for (let tabs = 0; tabs < 40; tabs += 1) {
    if ((await isAt(phone)) === step) return
    await presses(phone, 'Tab')
  }
  throw new Error(`No key leads to ${step}`)
}

it('Arjun replies in one of two circles, with keys alone, and nothing is lost without a connection', async () => {
  const play = played()
  const { origin, arjun, other: kamala, told } = play
  const { call, circle, paati } = await arjunAndPaati(play)
  const office = must(await call('startCircle', { name: 'Office' }))
  const cousins = must(await paati('startCircle', { name: 'Cousins' }))
  const post = await writes(call, 'The mango tree', [circle, office])
  const at = `${origin}/posts/${post}`

  // He comes from no list. Both circles are there, each with its name.
  await arjun.open(at)
  await arjun.sees('replies.reply', `Reply in ${circle.name}`)
  await arjun.taps('replies.reply', 'Reply in Office')
  expect(await arjun.says('reply.who')).toContain('Office')
  await goesTo(arjun, 'reply.way-write')
  await presses(arjun, 'Enter')
  await goesTo(arjun, 'reply.words')
  await arjun.tab.ask('Input.insertText', { text: 'Only for the office' })
  await arjun.tab.ask('Network.enable')
  await isOffline(arjun, true)
  await goesTo(arjun, 'reply.send')
  await presses(arjun, 'Enter')
  await expect.poll(() => text(arjun)).toContain('No connection. Everything is still here.')
  expect(await arjun.reads('reply.words')).toBe('Only for the office')
  await isOffline(arjun, false)
  await goesTo(arjun, 'reply.send')
  await presses(arjun, 'Enter')
  await arjun.sees('replies.one')
  await told('Arjun', 'sees both circles')
  expect(await text(arjun)).toContain('Replies in Office')
  expect(await text(arjun)).toContain('Only for the office')

  // She is only in one of the two, and learns nothing of the other.
  await kamala.tab.run(`localStorage.setItem('anvaya.language', 'ta-IN')`)
  await kamala.open(at)
  await kamala.sees('replies.reply', 'பதில்')
  expect(await text(kamala)).not.toContain('Office')
  expect(await text(kamala)).not.toContain('Only for the office')
  expect(await kamala.isThere('replies.show-new')).toBe(false)
  expect(await text(kamala)).not.toContain('Cousins')
  await kamala.taps('replies.reply')
  await kamala.sees('reply.record')
  await told('Kamala', 'replies in Tamil')
  await fitsLargeLetters(kamala)
  await kamala.taps('reply.way-write')
  await kamala.types('reply.words', 'மாமரம்!')
  await kamala.taps('reply.send')
  await kamala.sees('replies.one')
  // Her other circle has nothing to do with it, so nobody asks her to take it out of there.
  expect(String(await kamala.tab.run('location.href'))).not.toContain(cousins.id)
  expect(await kamala.isThere('taking.runs')).toBe(false)
  await kamala.taps('replies.more')
  await fitsLargeLetters(kamala)
  await told('Kamala', 'finds it there in Tamil')

  // With keys alone he deletes his, and goes on from where it stood.
  await goesTo(arjun, 'replies.more')
  await presses(arjun, 'Enter')
  await goesTo(arjun, 'replies.delete')
  await presses(arjun, 'Enter')
  await goesTo(arjun, 'replies.yes-delete')
  await presses(arjun, 'Enter')
  await arjun.sees('replies.gone')
  expect(await isAt(arjun)).toBe('replies.gone')
  expect(await text(arjun)).not.toContain('Only for the office')
}, 240_000)
