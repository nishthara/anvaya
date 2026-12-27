import { expect, it } from 'vitest'
import { asks } from '../support/gatherings'
import { must } from '../support/people'
import { DOUBTFUL } from '../support/safety'
import { arjunAndPaati, empties, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('title')
const SOON = { timeout: 20_000 }
const isOffline = (offline: boolean) => ({ offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })

it('Arjun and Paati give their conversation a title, and take it away', async () => {
  const play = played()
  const { arjun, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const her = must(await paatiCall('seeProfile', {}))
  const { thread } = must(await asks(call, circle, { id: her.id }, 'Where did you fall into the well?'))
  const findsIt = async (phone: typeof arjun) => {
    await phone.taps('me.open')
    await phone.taps('timeline.open')
    await phone.taps('circle.card')
    await phone.sees('title.open')
  }
  const heading = (phone: typeof arjun) => () =>
    phone.tab.run(`document.querySelector('[data-step="listen.title"]')?.innerText ?? null`)

  await findsIt(arjun)
  await arjun.taps('title.open')
  await arjun.types('title.words', 'The well')
  await told('Arjun', 'gives it a title')
  await fitsLargeLetters(arjun)
  await arjun.taps('title.save')
  await arjun.sees('title.saved')
  await expect.poll(heading(arjun)).toBe('The well')
  await expect.poll(() => arjun.isThere('title.check'), SOON).toBe(false)
  await paati.open(`${play.origin}/`)
  await findsIt(paati)
  expect(await heading(paati)()).toBe('The well')

  // While she types and has no connection, he changes it. She is told, and what she wrote stays.
  await paati.taps('title.open')
  await empties(paati, 'title.words')
  await paati.types('title.words', 'My fall')
  await paati.tab.ask('Network.enable')
  await paati.tab.ask('Network.emulateNetworkConditions', isOffline(true))
  await paati.taps('title.save')
  await expect.poll(() => paati.tab.run('document.body.innerText'), SOON).toContain('No connection')
  await arjun.taps('title.open')
  await arjun.types('title.words', ' of the house')
  await arjun.taps('title.save')
  await arjun.sees('title.saved')
  await paati.tab.ask('Network.emulateNetworkConditions', isOffline(false))
  await expect.poll(heading(paati), { timeout: 30_000 }).toBe('The well of the house')
  await paati.taps('title.save')
  await expect.poll(() => paati.tab.run('document.body.innerText'), SOON).toContain('It has another title since')
  expect(await paati.reads('title.words')).toBe('My fall')
  expect(await paati.isThere('title.saved')).toBe(false)
  await told('Kamala', 'is told that it has another title since')
  await paati.taps('title.save')
  await paati.sees('title.saved')
  await expect.poll(heading(arjun), SOON).toBe('My fall')

  await arjun.taps('title.open')
  await empties(arjun, 'title.words')
  await arjun.taps('title.save')
  await expect.poll(heading(arjun)).toBeNull()
  await expect.poll(heading(paati), SOON).toBeNull()

  // One that isn't fine stays with whoever gave it, and the page says so.
  await arjun.taps('title.open')
  await arjun.types('title.words', DOUBTFUL.slice(0, 80))
  await arjun.taps('title.save')
  await expect
    .poll(async () => (await arjun.isThere('title.check')) && arjun.says('title.check'), SOON)
    .toContain('Others go on seeing')
  await told('Arjun', 'reads that others do not see it')
  const thePage = must(await paatiCall('seeThread', { threadId: thread.id }))
  expect([thePage.title, thePage.check]).toEqual([undefined, undefined])
  expect(await paati.isThere('title.check')).toBe(false)
}, 180_000)
