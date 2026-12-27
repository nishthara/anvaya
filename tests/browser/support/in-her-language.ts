import { beforeAll, expect, it } from 'vitest'
import { asks, says, seeGathering } from '../../support/gatherings'
import { must } from '../../support/people'
import { movesIn, watchesMoves } from './moves'
import { paatiAtHome } from './paati'
import { playsWithTwoPhones } from './two-phones'

const QUESTION = 'Which bus did you take to school?'
const THANKS = 'Thank you, Paati. I had no idea.'
const IN_TAMIL = { [QUESTION]: 'எந்தப் பேருந்தில் பள்ளிக்குச் சென்றீர்கள்?', [THANKS]: 'நன்றி, பாட்டி. எனக்குத் தெரியவே தெரியாது.' }

/** There before the page is. The backend made both in her language once `sessionStorage.isMade` is set. */
const MADE_LATER = `{
  const real = window.fetch
  const made = ${JSON.stringify(IN_TAMIL)}
  window.looks = 0
  window.fetch = async (...asked) => {
    const answer = await real(...asked)
    if (!/\\/threads\\/[^/]+(\\/gathering)?$/.test(new URL(asked[0].url ?? asked[0], location.href).pathname)) return answer
    window.looks += 1
    const being = { transcript: null, translation: [], wordsWorthKeeping: [], nextQuestion: null }
    const isMade = Boolean(sessionStorage.isMade)
    const said = JSON.stringify(await answer.json(), (key, value) => value && made[value.text]
      ? { ...value, understanding: { ...being, status: isMade ? 'ready' : 'waiting' }, readAloud: isMade ? { text: made[value.text], url: 'https://files.test/read', expiresAt: '2030-01-01T00:00:00Z' } : null }
      : value)
    return new Response(said, { status: answer.status, headers: { 'content-type': 'application/json' } })
  }
}`
/** Where the focus is, which a screen reader reads, and whether all of it is in sight. */
const READ_NOW = `(() => {
  const { top, bottom } = document.activeElement.getBoundingClientRect()
  return [document.activeElement.innerText, top >= 0 && bottom <= innerHeight]
})()`
const SOON = { timeout: 20_000 }
/** Long enough for another look, and for a frame after it. What comes just after a touch would count as its result. */
const rests = (ms = 1000) => new Promise((resolve) => setTimeout(resolve, ms))

/** What was said to Paati, in the design that DESIGN names. */
export function readsInHerLanguage(design: string): void {
  const played = playsWithTwoPhones(`in-her-language ${design}`)
  const phone = () => played().other
  const reads = () => phone().tab.run('document.querySelector("main").innerText')
  const isMade = (is: boolean) => phone().tab.run(is ? 'sessionStorage.isMade = 1' : 'sessionStorage.clear()')
  const looks = async () => Number(await phone().tab.run('window.looks'))
  const opens = async (path: string, step: string) => {
    await phone().open(`${played().origin}/`)
    await phone().sees('home.ask')
    await phone().open(played().origin + path)
    await phone().sees(step)
  }
  let family: Awaited<ReturnType<typeof paatiAtHome>>
  beforeAll(async () => {
    family = await paatiAtHome(played())
    await watchesMoves(phone().tab)
    await phone().tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: MADE_LATER })
  }, 90_000)
  const isAsked = async () => must(await asks(family.arjun, family.circle, family.her, QUESTION)).thread.id

  it('Paati answers a question that comes in her language while she looks at it', async () => {
    const { told } = played()
    await opens(`/threads/${await isAsked()}/tell`, 'answer.question')
    expect(await reads()).toContain(QUESTION)
    await rests()
    await isMade(true)
    await phone().sees('theirs.show')
    await rests()
    expect(await movesIn(phone().tab)).toEqual([])
    expect(await reads()).not.toContain(IN_TAMIL[QUESTION])
    await told('Kamala', 'may see it in her language')
    const looked = await looks()
    await rests(5000)
    expect(await looks()).toBe(looked)
    // So little fits on this phone that the question is out of sight where the button is.
    await phone().holds(390, 480)
    await phone().taps('theirs.show')
    await expect.poll(reads).toContain(IN_TAMIL[QUESTION])
    await expect.poll(() => phone().tab.run(READ_NOW)).toEqual([IN_TAMIL[QUESTION], true])
    await phone().holds(390, 844)
    expect(await phone().isThere('theirs.show')).toBe(false)
    expect(await phone().isThere('theirs.by-ai')).toBe(true)
    await phone().taps('theirs.original')
    await expect.poll(reads).toContain(QUESTION)
    await told('Kamala', 'reads both')
  }, 120_000)

  it('Paati reads in her language what Arjun asked and said about her story', async () => {
    const { told } = played()
    const { arjun, paati } = family
    const threadId = await isAsked()
    const story = await says(paati, threadId, 'The number 12, and it was always late.')
    must(await arjun('confirmSpeaker', { turnId: story.id }))
    await says(arjun, threadId, THANKS)
    expect(must(await seeGathering(paati, threadId)).threads[0]?.turns).toHaveLength(3)
    await isMade(false)
    await opens(`/threads/${threadId}`, 'gathering.new-story')
    await expect.poll(reads).toContain(THANKS)
    await rests()
    await isMade(true)
    const before = await looks()
    await phone().tab.run(`document.dispatchEvent(new Event('visibilitychange'))`)
    await expect.poll(looks, { timeout: 70_000 }).toBeGreaterThan(before)
    await rests()
    expect(await movesIn(phone().tab)).toEqual([])
    expect(await reads()).toContain(QUESTION)

    await opens(`/threads/${threadId}`, 'gathering.new-story')
    await expect.poll(reads, SOON).toContain(IN_TAMIL[QUESTION])
    expect(await reads()).toContain(IN_TAMIL[THANKS])
    expect(await reads()).not.toContain(THANKS)
    expect(await phone().tab.run(`document.querySelectorAll('[data-step="theirs.by-ai"]').length`)).toBe(2)
    await phone().tab.run(`document.querySelectorAll('[data-step="theirs.original"]')[1].click()`)
    await expect.poll(reads).toContain(THANKS)
    await told('Kamala', 'reads what Arjun said in both')
  }, 150_000)
}
