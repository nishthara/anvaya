import { expect, it } from 'vitest'
import { ask, must, QUESTION } from '../support/people'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('talking')

/** Which microphones the page opened, and whether each is closed. */
const WATCH_MICROPHONE = `(() => {
  window.heardBy = []
  const devices = navigator.mediaDevices
  const open = devices.getUserMedia.bind(devices)
  devices.getUserMedia = async (wanted) => {
    const stream = await open(wanted)
    window.heardBy.push(...stream.getTracks())
    return stream
  }
})()`
const IS_LISTENING = `window.heardBy.some((track) => track.readyState === 'live')`
const ALL_OF_IT = `const button = document.querySelector('[data-step="talking.go"]')
  const place = () => button.getBoundingClientRect()
  /** Not in the last pixel at an edge of the window: in a part of it Chrome says that nothing is there, whatever is. */
  const liesOnIt = () => [place().top + 4, place().bottom - 4].filter((at) => at >= 1 && at <= innerHeight - 1).flatMap((at) => {
    const what = document.elementFromPoint((place().left + place().right) / 2, at)
    return button.contains(what) ? [] : [{ at, scrolledTo: scrollY, window: innerHeight, what: what && what.outerHTML.slice(0, 120) }]
  })`
/** Without scrolling for her: all of it is on the screen, and nothing lies on it. Gives back what is wrong with that. */
const WHY_NOT_IN_SIGHT = `(() => {
  ${ALL_OF_IT}
  if (button === null) return ['It is not there', document.body.innerText.slice(0, 300)]
  const { top, bottom } = place()
  if (top < 0 || bottom > innerHeight) return [{ top, bottom, scrolledTo: scrollY, window: innerHeight }]
  return liesOnIt()
})()`
/** Wherever she scrolls to, whatever can be seen of it can be tapped. Gives back where not, and what lies there. */
const WHAT_LIES_ON_IT = `(() => {
  ${ALL_OF_IT}
  const [before, found] = [scrollY, []]
  for (let y = 0; y <= document.documentElement.scrollHeight - innerHeight; y += 20) {
    scrollTo(0, y)
    found.push(...liesOnIt())
  }
  scrollTo(0, before)
  return found
})()`
/** Every place where the button stands once the hello is there, in each frame. */
const WHERE_IT_STANDS = `{
  window.places = new Set()
  const look = () => {
    const button = document.querySelector('[data-step="talking.press"], [data-step="talking.stop"]')
    if (button && document.querySelector('[data-step="talking.says"]')) window.places.add(Math.round(button.getBoundingClientRect().top + scrollY))
    requestAnimationFrame(look)
  }
  look()
}`
/** Other phones have other letters, and a line is longer there. */
const WIDER = `document.body.style.letterSpacing = '0.08em'`
/** There before the page is, for the page asks with the `fetch` it found. From `holdsBack()` on, no answer comes until `letGo()`. */
const MAY_HOLD_BACK = `{
  const real = window.fetch
  let until = Promise.resolve()
  window.holdsBack = () => { until = new Promise((letGo) => { window.letGo = letGo }) }
  window.fetch = async (...asked) => {
    if (String(asked[0].url ?? asked[0]).endsWith('/turns')) await until
    return real(...asked)
  }
}`

it('Paati talks to Anvaya from home, sees whom it understood, and opens everything herself', async () => {
  const play = played()
  const { origin, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const her = must(await paatiCall('seeProfile', {}))
  must(await ask(call, { circleId: circle.id, tellerId: her.id, question: QUESTION, withoutJoining: false }))
  const path = () => paati.tab.run('window.location.pathname')
  const presses = async (key: string) => {
    const of = { key, code: key, windowsVirtualKeyCode: key === 'Tab' ? 9 : 13, ...(key === 'Enter' && { text: '\r' }) }
    await paati.tab.ask('Input.dispatchKeyEvent', { type: 'keyDown', ...of })
    await paati.tab.ask('Input.dispatchKeyEvent', { type: 'keyUp', ...of })
  }
  /** Once it listens, she says something for a little longer than a second, and presses again. */
  const says = async () => {
    await paati.sees('talking.listening')
    expect(await paati.tab.run(IS_LISTENING)).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await paati.taps('talking.stop')
    await expect.poll(() => paati.tab.run(IS_LISTENING)).toBe(false)
  }
  /** From home, as every time. Going there leaves the page, so it hears the hello again. */
  const comesIn = async () => {
    await paati.open(`${origin}/`)
    await paati.taps('talking.open')
    await paati.sees('talking.press')
    await paati.tab.run(WATCH_MICROPHONE)
  }

  // Without her yes to AI there is no way in, but her own page says that there could be one.
  await paati.open(`${origin}/`)
  await paati.sees('home.new-question')
  expect(await paati.isThere('talking.open')).toBe(false)
  await paati.taps('me.open')
  await paati.sees('talking.with-a-yes')
  // Whoever has the address gets the question first.
  await paati.open(`${origin}/talk`)
  await paati.sees('talking.ai-no')
  expect(await paati.isThere('talking.press')).toBe(false)
  await told('Kamala', 'is asked whether AI may')
  await paati.taps('talking.ai-yes')
  await paati.sees('talking.press')

  // Nothing listens or speaks before she presses, no name is there, and all of it fits.
  await comesIn()
  await told('Kamala', 'can talk to Anvaya')
  expect(await paati.tab.run('window.heardBy.length')).toBe(0)
  expect(await paati.tab.run('document.body.innerText')).not.toContain('Arjun')
  expect(await paati.tab.run('document.body.innerText')).toContain('Sarvam')
  await fitsLargeLetters(paati)
  await paati.holds(360, 640)
  expect(await paati.hasInSight('talking.press')).toBe('all')
  await paati.holds(390, 844)

  // By keyboard: hello, and then it listens by itself.
  await paati.tab.run(`document.querySelector('[data-step="talking.press"]').focus()`)
  await paati.tab.run(WHERE_IT_STANDS)
  await presses('Enter')
  await paati.sees('talking.listening')
  await told('Kamala', 'is heard')
  // By itself it says one thing after the other below the button, which never moves under her finger.
  expect(await paati.tab.run('[...window.places].length')).toBe(1)

  // "Any new messages?" It says what is new, and opens nothing by itself.
  await says()
  await paati.sees('talking.thing')
  expect(await paati.says('talking.thing')).toContain('Arjun')
  await told('Kamala', 'hears what is new')
  // "Play the one from Arjun"
  await paati.taps('talking.press')
  await says()
  await paati.sees('talking.thing')
  await fitsLargeLetters(paati)
  expect(await path()).toBe('/talk')
  await paati.taps('talking.thing')
  await expect.poll(path).toMatch(/^\/threads\/.+\/tell$/u)

  // "Send a message to Arjun" on a small phone with large letters. It shows whom it understood, in sight by itself.
  await paati.tab.ask('Page.enable')
  await paati.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: MAY_HOLD_BACK })
  await comesIn()
  await paati.holds(360, 640)
  await paati.needsLetters(24)
  await paati.tab.run(WIDER)
  await paati.tab.run('window.holdsBack()')
  await paati.taps('talking.press')
  await says()
  await paati.tab.run('scrollTo(0, 0)')
  expect(await paati.isThere('talking.go')).toBe(false)
  await paati.tab.run('window.letGo()')
  await expect.poll(() => paati.tab.run(WHY_NOT_IN_SIGHT)).toEqual([])
  expect(await paati.tab.run(WHAT_LIES_ON_IT)).toEqual([])
  await told('Kamala', 'sees it on a small phone')
  await paati.needsLetters(16)
  await expect.poll(() => paati.tab.run(WHAT_LIES_ON_IT)).toEqual([])
  await fitsLargeLetters(paati)
  expect(await paati.says('talking.go')).toContain('Arjun')
  await told('Kamala', 'sees whom it understood')
  expect(await path()).toBe('/talk')
  await paati.taps('talking.go')
  await expect.poll(path).toBe('/post')
  await expect.poll(() => paati.tab.run('document.body.innerText')).toContain('Arjun')
  expect(must(await call('seeLetters', {})).items).toEqual([])

  // It isn't sure, and offers the ordinary pages. Then "I want to ask Arjun something".
  await comesIn()
  await paati.taps('talking.press')
  await says()
  await paati.sees('talking.write')
  await told('Kamala', 'isn’t understood')
  await paati.taps('talking.press')
  await says()
  await paati.sees('talking.go')
  expect(await paati.reads('talking.go')).toContain('/ask?')

  // She leaves while it listens, and the microphone closes.
  await paati.taps('talking.press')
  await paati.sees('talking.listening')
  await paati.tab.run('window.history.back()')
  await expect.poll(path).not.toBe('/talk')
  await expect.poll(() => paati.tab.run(IS_LISTENING)).toBe(false)

  // Without a connection it says so, and the ordinary pages are still there.
  await comesIn()
  await paati.tab.ask('Network.enable')
  const connection = { latency: 0, downloadThroughput: -1, uploadThroughput: -1 }
  await paati.tab.ask('Network.emulateNetworkConditions', { offline: true, ...connection })
  await paati.taps('talking.press')
  await paati.sees('talking.trouble')
  await paati.sees('talking.ask')
  await told('Kamala', 'has no connection')
}, 180_000)
