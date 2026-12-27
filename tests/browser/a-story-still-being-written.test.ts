import { expect, it } from 'vitest'
import { addSide, asks, says } from '../support/gatherings'
import { must } from '../support/people'
import { readingsIn } from '../support/readings'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('writing')
const SIDE = 'The mango tree had one more nest in it that year.'
/** There before the page is. What was added is a recording, and `window.words` says how far its words are. */
const RECORDED = `{
  const real = window.fetch
  window.words = 'waiting'
  const voiceMayCome = new Promise((resolve) => { window.letsVoiceCome = resolve })
  const nothing = { transcript: null, translation: [], wordsWorthKeeping: [], nextQuestion: null }
  const words = ${JSON.stringify(SIDE)}.split(' ').map((text, n) => ({ text, startMs: n * 400, endMs: n * 400 + 300 }))
  window.fetch = async (...asked) => {
    const { pathname } = new URL(asked[0].url ?? asked[0], location.href)
    // Arjun has lent a voice, so there are two ways to choose from.
    if (window.lentTo && pathname.endsWith('/me/voice')) {
      await voiceMayCome
      const voice = { mediaId: crypto.randomUUID(), circles: [window.lentTo], agreedAt: new Date().toISOString() }
      return Response.json({ voice })
    }
    const answer = await real(...asked)
    if (!pathname.endsWith('/gathering')) return answer
    const told = await answer.json()
    for (const { turns } of told.threads ?? []) {
      for (const turn of turns.filter(({ text }) => text === ${JSON.stringify(SIDE)})) {
        const transcript = window.words === 'ready' ? { language: 'en-IN', words } : null
        Object.assign(turn, { text: null, hasAudio: true })
        turn.understanding = { ...nothing, status: window.words, transcript }
      }
    }
    return Response.json(told, { status: answer.status })
  }
}`
/** The words are asked for every few seconds. */
const SOON = { timeout: 15_000 }

it('keeps its place for the button while the words of a recording are still coming', async () => {
  const all = played()
  const { origin, arjun, told } = all
  const { call, circle, paati } = await arjunAndPaati(all)
  const { id } = must(await paati('seeProfile', {}))
  const { thread } = must(await asks(call, circle, { id }, 'What was it like after the rain?'))
  const story = await says(paati, thread.id, 'It rained all night.')
  must(await call('confirmSpeaker', { turnId: story.id }))
  must(await addSide(call, thread.id, SIDE))
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.lentTo = ${JSON.stringify({ id: circle.id, name: circle.name })};${RECORDED}`,
  })

  /** The story has a button of its own, above the one of what was added. */
  const button = `[...document.querySelectorAll('[data-step="story.read"]')][1]`
  const section = () => arjun.tab.run(`${button}.closest('section').innerText`)
  /** What a screen reader says by itself. */
  const isSaid = () =>
    arjun.tab.run(
      `[...${button}.closest('section').querySelectorAll('[role="status"]')].map((one) => one.innerText).join()`,
    )
  const opens = async () => {
    await arjun.open(`${origin}/threads/${thread.id}`)
    await arjun.sees('mine.delete')
  }
  /** Before it is known that Arjun lent his voice, however fast the machine is. It is known long after the tap. */
  const tapsEarly = async () => {
    await arjun.tab.run(`${button}.click()`)
    await expect.poll(section, SOON).toContain('One moment…')
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(await section()).not.toContain('In my own voice')
    const early = await below()
    await arjun.tab.run('window.letsVoiceCome()')
    await expect.poll(section, SOON).toContain('In my own voice')
    expect(await below()).toBe(early)
  }
  const below = () =>
    arjun.tab.run(
      `Math.round(document.querySelector('[data-step="mine.delete"]').getBoundingClientRect().top + scrollY)`,
    )
  const hasWords = () => arjun.tab.run(`document.body.textContent.includes('nest')`)

  await opens()
  await expect.poll(() => arjun.tab.run(`Boolean(${button})`), SOON).toBe(true)
  await arjun.tab.run('window.letsVoiceCome()')
  const before = await below()
  expect(await hasWords()).toBe(false)
  await arjun.tab.run(`window.words = 'ready'`)
  await expect.poll(hasWords, SOON).toBe(true)
  expect(await below()).toBe(before)

  // Tapped too early, it waits, and still asks for nothing by itself.
  await opens()
  await tapsEarly()
  await arjun.tab.run(`${button}.scrollIntoView({ block: 'center' })`)
  await expect.poll(section, SOON).toContain('In my own voice')
  expect(await isSaid()).toBe('One moment…')
  await told('Arjun', 'waits for the words')
  const whileWaiting = await below()
  // Both ways stand there already, and nothing happens when they are tapped.
  expect(await arjun.isThere('story.read-standard')).toBe(false)
  expect(await arjun.isThere('story.read-own')).toBe(false)
  await arjun.tab.run(`window.words = 'ready'`)
  await arjun.sees('story.read-standard')
  await arjun.sees('story.read-own')
  expect(await section()).not.toContain('One moment…')
  expect(await below()).toBe(whileWaiting)
  expect(await readingsIn(call, circle)).toEqual([])

  // The words never come. The button stays where it is, and says no more than it has to.
  await opens()
  await tapsEarly()
  await expect.poll(section, SOON).toContain('In my own voice')
  const beforeTrouble = await below()
  await arjun.tab.run(`window.words = 'failed'`)
  await arjun.sees('story.trouble')
  expect(await arjun.says('story.trouble')).toBe("This story can't be read aloud.")
  expect(await section()).toContain('Read it to me')
  expect(await section()).not.toContain('voice')
  expect(await arjun.isThere('story.read-standard')).toBe(false)
  expect(await below()).toBe(beforeTrouble)
  await told('Arjun', 'learns that it can’t be read')
  expect(await readingsIn(call, circle)).toEqual([])
}, 120_000)
