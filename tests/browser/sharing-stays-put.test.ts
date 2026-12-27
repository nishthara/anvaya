import { expect, it, vi } from 'vitest'
import { arjunStartsACircle, must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { movesIn, watchesMoves } from './support/moves'
import { choosesPicture } from './support/pictures'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

// The other designs come once this one is locked.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('sharing-stays-put')

it('no circle moves while AI reads, and nothing is sent where nobody could open it', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  must(await call('startCircle', { name: 'Cousins' }))
  await signsIn({ origin, arjun })
  must(await call('setConsent', { kind: 'ai_processing', granted: true }))

  await watchesMoves(arjun.tab)
  await arjun.open(`${origin}/post?circle=${circle.id}`)
  await arjun.taps('post.way-page')
  await arjun.tab.run(choosesPicture('post.choose-page'))
  await arjun.taps('post.read')
  await arjun.sees('post.words')
  await told('Arjun', 'waits while AI reads')
  await expect.poll(() => arjun.reads('post.words'), { timeout: 30_000 }).not.toBe('')
  await told('Arjun', 'has what AI read')
  expect(await movesIn(arjun.tab)).toEqual([])

  const canSend = () => arjun.tab.run(`document.querySelector('[data-step="post.send"]').disabled === false`)
  const press = (name: string) =>
    arjun.tab.run(
      `[...document.querySelectorAll('[data-step="post.circle"]')].find((one) => one.innerText === '${name}').click()`,
    )
  await arjun.open(`${origin}/post`)
  await arjun.taps('post.way-write')
  await arjun.types('post.words', 'See you at the wedding')
  await press('Cousins')
  await expect.poll(canSend).toBe(true)
  await arjun.taps('post.when-slow')
  expect(await arjun.says('post.nobody-yet')).toContain('Nobody else is in this circle yet')
  expect(await canSend()).toBe(false)
  await fitsLargeLetters(arjun)
  await told('Arjun', 'learns that nobody else is there yet')
  await press(circle.name)
  await expect.poll(() => arjun.says('post.nobody-yet')).toContain('Nobody else is in Cousins yet')
  expect(await canSend()).toBe(true)
  await arjun.taps('post.when-now')
  await expect.poll(() => arjun.isThere('post.nobody-yet')).toBe(false)
}, 120_000)
