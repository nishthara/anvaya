import { expect } from 'vitest'
import { asks } from '../../support/gatherings'
import { must, PAATI_LOGIN } from '../../support/people'
import { arjunAndPaati, fitsLargeLetters } from './family'
import { talks } from './play'
import type { Played } from './two-phones'

type Phone = Played['arjun']

const text = async ({ tab }: Phone) => String(await tab.run('document.body.innerText'))
const cutsOff = ({ tab }: Phone, offline: boolean) =>
  tab.ask('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })

/** Her phone never hears that something was sent, once `window.losesNext` says so. The app takes `fetch` as it opens. */
const LOSES_ONE = `(() => {
  const real = window.fetch
  window.fetch = async (...given) => {
    const answer = await real(...given)
    if (!window.losesNext || !String(given[0]).endsWith('/turns')) return answer
    window.losesNext = false
    throw new TypeError('The connection is gone')
  }
})()`

/** The names of all that waits on her phone. */
const waiting = async ({ tab }: Phone) =>
  (await tab.run(`new Promise((done, fails) => {
    const opening = indexedDB.open('anvaya', 1)
    opening.onerror = () => fails(opening.error)
    opening.onsuccess = () => {
      const names = opening.result.transaction('drafts').objectStore('drafts').getAllKeys()
      names.onsuccess = () => (opening.result.close(), done(names.result))
    }
  })`)) as string[]
const SOMEBODY_ELSES = 'tell-somebody-else-another-question'
const somebodyElseHasOne = ({ tab }: Phone) =>
  tab.run(`new Promise((done) => {
    const opening = indexedDB.open('anvaya', 1)
    opening.onsuccess = () => {
      const change = opening.result.transaction('drafts', 'readwrite')
      change.objectStore('drafts').put({}, '${SOMEBODY_ELSES}')
      change.oncomplete = () => (opening.result.close(), done(true))
    }
  })`)

const answersTo = async (call: Awaited<ReturnType<typeof arjunAndPaati>>['call'], threadId: string) =>
  must(await call('seeThread', { threadId: threadId })).turns.map(({ kind, text: words }) => [kind, words])

/** She was asked three times, and has an account. It is there once, through a reload, a lost answer and signing in anew. */
export async function typesAnAnswer(play: Played): Promise<void> {
  const { origin, other: paati, told } = play
  const { call, circle, paati: hers } = await arjunAndPaati(play)
  const { members } = must(await call('seeCircle', { circleId: circle.id }))
  const kamala = members.find(({ joined, name }) => joined && name !== 'Arjun')
  if (!kamala) throw new Error('She has joined')
  const asked = async (words: string) => must(await asks(call, circle, kamala, words)).thread.id

  await paati.tab.ask('Page.enable')
  await paati.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: LOSES_ONE })

  const river = await asked('Where did you two meet?')
  await paati.open(`${origin}/threads/${river}/tell`)
  await paati.sees('answer.record')
  expect(await paati.hasInSight('answer.record'), 'the big button').toBe('all')
  await told('Kamala', 'can say it or write it')
  await paati.taps('answer.write')
  await paati.types('answer.words', 'By the river')
  await told('Kamala', 'types her answer')
  await fitsLargeLetters(paati)
  // Nothing about writing it down, because it is written already.
  expect(await paati.isThere('answer.ai-yes')).toBe(false)

  // The page closes by itself, as on an old phone.
  await paati.open(`${origin}/threads/${river}/tell`)
  await paati.sees('answer.words')
  expect(await paati.reads('answer.words')).toBe('By the river')

  // No connection, and then an answer that never comes.
  await paati.tab.ask('Network.enable')
  await cutsOff(paati, true)
  await paati.taps('answer.send')
  await expect.poll(() => text(paati)).toContain('No connection. Your story is safe on this phone.')
  await told('Kamala', 'has no connection')
  await cutsOff(paati, false)
  await paati.tab.run('window.losesNext = true')
  await paati.taps('answer.send')
  await expect.poll(() => answersTo(call, river)).toHaveLength(2)
  await expect.poll(() => paati.tab.run('window.losesNext')).toBe(false)
  await expect.poll(() => text(paati)).toContain('No connection')
  expect(await paati.isThere('answer.thanks')).toBe(false)
  await paati.taps('answer.send')
  await paati.sees('answer.thanks')
  await told('Kamala', 'has sent it')
  expect(await answersTo(call, river)).toEqual([
    ['question', 'Where did you two meet?'],
    ['story', 'By the river'],
  ])

  // She records and types: both stay, and it says which one goes.
  const train = await asked('How did you come to Chennai?')
  await paati.open(`${origin}/threads/${train}/tell`)
  await paati.sees('answer.record')
  expect(await paati.isThere('answer.words')).toBe(false)
  await paati.taps('answer.write')
  await paati.types('answer.words', 'By train')
  await paati.taps('answer.say')
  expect(await paati.says('answer.which-goes')).toBe('What you typed is sent.')
  await paati.taps('answer.record')
  await paati.sees('answer.stop')
  // Which one goes isn't settled yet.
  expect(await paati.isThere('answer.which-goes')).toBe(false)
  expect(await paati.isThere('answer.send')).toBe(false)
  await talks()
  await paati.taps('answer.stop')
  await paati.sees('answer.play-back')
  await paati.sees('answer.ai-yes')
  expect(await paati.says('answer.which-goes')).toContain('the recording is sent, and not what you typed')
  await told('Kamala', 'has recorded and typed')
  await paati.taps('answer.write')
  expect(await paati.reads('answer.words')).toBe('By train')
  expect(await paati.says('answer.which-goes')).toContain('the recording is sent')
  await told('Kamala', 'sees which one goes')
  await fitsLargeLetters(paati)
  await paati.taps('answer.ai-no')
  await paati.taps('answer.send')
  await paati.sees('answer.thanks')
  expect(must(await call('seeThread', { threadId: train })).turns).toMatchObject([{}, { hasAudio: true, text: null }])

  // She has both, and would rather send what she typed.
  const boat = await asked('Were you ever on a boat?')
  await paati.open(`${origin}/threads/${boat}/tell`)
  await paati.taps('answer.write')
  await paati.types('answer.words', 'Only once')
  await paati.taps('answer.say')
  await paati.taps('answer.record')
  await paati.sees('answer.stop')
  await talks()
  await paati.taps('answer.stop')
  await paati.taps('answer.words-instead')
  expect(await paati.reads('answer.words')).toBe('Only once')
  expect(await paati.isThere('answer.which-goes')).toBe(false)
  await fitsLargeLetters(paati)
  await paati.taps('answer.send')
  await paati.sees('answer.thanks')
  expect((await answersTo(call, boat))[1]).toEqual(['story', 'Only once'])

  // It arrived, she never heard so, and she deleted it to tell it otherwise.
  const school = await asked('Where did you go to school?')
  await paati.open(`${origin}/threads/${school}/tell`)
  await paati.taps('answer.write')
  await paati.types('answer.words', 'Far away')
  await paati.tab.run('window.losesNext = true')
  await paati.taps('answer.send')
  await expect.poll(() => text(paati)).toContain('No connection')
  const [, gone] = must(await hers('seeThread', { threadId: school })).turns
  must(await hers('deleteTurn', { turnId: gone?.id ?? '' }))
  await paati.taps('answer.send')
  await expect.poll(() => text(paati)).toContain("That didn't work")
  await paati.taps('answer.send')
  await paati.sees('answer.thanks')
  expect(await answersTo(call, school)).toHaveLength(2)

  // She was signed out meanwhile. What she typed is there, and goes once she is in again.
  const cat = await asked('Did you have a cat?')
  await paati.open(`${origin}/threads/${cat}/tell`)
  await paati.taps('answer.write')
  await paati.types('answer.words', 'Two of them')
  must(await hers('signOutOthers', {}))
  await paati.taps('answer.send')
  await paati.sees('sign-in.email')
  expect(await paati.reads('answer.words')).toBe('Two of them')
  await paati.types('sign-in.email', PAATI_LOGIN.email)
  await paati.types('sign-in.password', PAATI_LOGIN.password)
  await paati.taps('sign-in.go')
  await paati.sees('answer.thanks')
  expect((await answersTo(call, cat))[1]).toEqual(['story', 'Two of them'])

  // Nothing of hers waits, so nothing is said about it.
  await somebodyElseHasOne(paati)
  await paati.open(`${origin}/me`)
  await paati.sees('me.sign-out')
  expect(await paati.isThere('me.unsent')).toBe(false)

  // She says and types something, sends neither, and signs out. Then only somebody else's is still on the phone.
  const songs = await asked('What did you sing?')
  await paati.open(`${origin}/threads/${songs}/tell`)
  await paati.taps('answer.write')
  await paati.types('answer.words', 'Everything')
  await paati.taps('answer.say')
  await paati.taps('answer.record')
  await paati.sees('answer.stop')
  await talks()
  await paati.taps('answer.stop')
  await paati.sees('answer.play-back')
  await expect.poll(() => waiting(paati)).toHaveLength(3)
  await paati.open(`${origin}/me`)
  await paati.sees('me.sign-out')
  expect(await paati.says('me.unsent')).toBe("If you sign out, the answer you haven't sent is deleted.")
  await told('Kamala', 'is about to sign out')
  await fitsLargeLetters(paati)
  // The same page is open in another tab, with what she typed. It goes there too, and nothing comes back from there.
  const inOther = (code: string) => paati.tab.run(`((other) => ${code})(window.otherTab.document)`)
  const typedThere = `other.querySelector('[data-step="answer.words"] textarea, textarea[data-step="answer.words"]')`
  await paati.tab.run(`void (window.otherTab = window.open('/threads/${songs}/tell'))`)
  await expect.poll(() => inOther(`Boolean(other.querySelector('[data-step="answer.write"]'))`)).toBe(true)
  await inOther(`other.querySelector('[data-step="answer.write"]').click()`)
  await expect.poll(() => inOther(`${typedThere}?.value`)).toBe('Everything')
  await paati.taps('me.sign-out')
  await expect.poll(() => waiting(paati)).toEqual([SOMEBODY_ELSES])
  await expect.poll(() => inOther(`${typedThere} === null`)).toBe(true)
  await expect.poll(() => waiting(paati)).toEqual([SOMEBODY_ELSES])
}
