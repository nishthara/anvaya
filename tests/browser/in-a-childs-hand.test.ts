import { expect, it } from 'vitest'
import { createChild, seeChildren, shelves, takeOffShelf } from '../support/children'
import { ARJUN, arjunStartsACircle, must } from '../support/people'
import { asksAnswersListens, choosesHowLong } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('hand')

/** Whether "Need help?" was ever there. */
const SEES_HELP = `{
  window.hadHelp = false
  const look = () => { window.hadHelp ||= document.querySelector('[data-step="help.need"]') !== null }
  new MutationObserver(look).observe(document, { childList: true, subtree: true })
}`

/** A mistake of ours, made up: the shelf can't be drawn, because the title of a story can't. */
const NO_SHELF = `{
  const real = document.createElement.bind(document)
  document.createElement = (name, ...more) => {
    if (name === 'b' && !sessionStorage.getItem('has-shelf')) throw new Error('Made up')
    return real(name, ...more)
  }
}`

it('Arjun gives his phone to his child, who hears Appa and gets nowhere else, until Arjun takes it back', async () => {
  const { origin, local, arjun, other: appa, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const child = must(await createChild(call, circle))
  await asksAnswersListens({ origin, arjun, appa, told: () => Promise.resolve() })
  const [thread] = must(await call('seeThreads', { circleId: circle.id })).items
  if (!thread) throw new Error('The question never arrived')
  const { turns } = must(await call('seeThread', { threadId: thread.id }))
  const story = turns.find(({ kind }) => kind === 'story')
  if (!story) throw new Error('Appa told nothing')
  const show = { turnId: story.id, status: 'approved' as const, keepScenes: [0, 1] }
  await expect.poll(async () => (await call('directShow', show)).ok, { timeout: 15_000 }).toBe(true)
  await shelves(call, child.id, story.id)

  await arjun.open(`${origin}/children/${child.id}`)
  await arjun.taps('child.hand-over')
  await choosesHowLong(arjun)
  await arjun.sees('view.open')
  await told('Arjun', 'is told how he gets his phone back')
  await arjun.taps('view.open')
  await arjun.sees('view.story')
  await told('Arjun', 'gives it to Kuttima, who sees the shelf')

  // Whatever is typed or tapped: nothing else is there, not even after loading it anew.
  for (const address of ['/', '/me', `/threads/${thread.id}`, '/ask', '/sign-up', '/children']) {
    await arjun.open(origin + address)
    await arjun.sees('view.story')
    expect([address, await arjun.tab.run('document.querySelectorAll("a[href], nav").length')]).toEqual([address, 0])
  }

  await arjun.taps('view.story')
  await arjun.sees('view.play')
  expect(await arjun.isThere('show.scene')).toBe(true)
  await arjun.taps('view.play')
  await told('Arjun', 'lets Kuttima hear Appa and see the puppets')
  await arjun.holds(360, 640)
  await arjun.needsLetters(24)
  expect(await arjun.tab.run('document.documentElement.scrollWidth')).toBe(360)
  await told('Arjun', 'needs large letters')
  await arjun.needsLetters(16)
  await arjun.holds(390, 844)
  // Numbers to call are for grown-ups.
  expect(await arjun.isThere('help.need')).toBe(false)
  await arjun.taps('view.back')
  // Not for a moment either, while the page begins.
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: SEES_HELP })
  await arjun.open(`${origin}/children`)
  await arjun.sees('view.story')
  expect(await arjun.tab.run('window.hadHelp')).toBe(false)

  // When the shelf can't be drawn, a child reads calm words, and a grown-up still gets the phone back.
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: NO_SHELF })
  await arjun.open(`${origin}/`)
  await arjun.sees('view.leave')
  expect(await arjun.tab.run('document.body.innerText')).toContain('Something went wrong')
  expect(await arjun.tab.run('document.querySelectorAll("a[href], nav").length')).toBe(0)
  expect(await arjun.tab.run('window.hadHelp')).toBe(false)
  await told('Arjun', 'can still take his phone back when the shelf breaks')
  await arjun.taps('view.leave')
  await arjun.sees('view.password')
  await arjun.tab.run(`sessionStorage.setItem('has-shelf', 'yes')`)
  await arjun.open(`${origin}/children`)
  await arjun.sees('view.story')

  await arjun.taps('view.leave')
  await arjun.types('view.password', 'a guess of a child')
  await arjun.taps('view.yes-leave')
  await expect.poll(() => arjun.tab.run('document.body.innerText'), { timeout: 10_000 }).toContain('not right')
  await told('Arjun', 'sees that a guess does not work')
  await arjun.taps('view.stay')
  await arjun.sees('view.story')

  await arjun.taps('view.leave')
  await arjun.types('view.password', ARJUN.password)
  await arjun.taps('view.yes-leave')
  await arjun.sees('children.child')
  await told('Arjun', 'has his phone back')
  expect(must(await seeChildren(call)).items).toHaveLength(1)

  // A story that he takes away goes from the phone in the hand of his child too.
  await arjun.open(`${origin}/children/${child.id}`)
  await arjun.taps('child.hand-over')
  await choosesHowLong(arjun)
  await arjun.taps('view.open')
  await arjun.taps('view.story')
  await arjun.sees('view.play')
  must(await takeOffShelf(call, child.id, story.id))
  await expect.poll(() => arjun.isThere('view.play'), { timeout: 20_000 }).toBe(false)
  expect(await arjun.isThere('view.story')).toBe(false)
  await told('Arjun', 'has taken the story away, and the shelf is empty')
}, 240_000)
