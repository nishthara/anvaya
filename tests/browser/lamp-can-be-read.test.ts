import type { CircleId, PersonId } from '@anvaya/shared'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createChild, shelves } from '../support/children'
import { appaSends, madeUpRecording } from '../support/local'
import { appaIn, ARJUN, ask, must, QUESTION } from '../support/people'
import { createPost, writes } from '../support/timelines'
import { readsEverything } from './support/contrast'
import { arjunAndPaati } from './support/family'
import { choosesHowLong, talks } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'
import type { Played } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

// With a globe, so that its list is looked at too.
vi.stubEnv('UNCHECKED_LANGUAGES', 'yes')
const played = playsWithTwoPhones('lamp can be read')

/**
 * Every word in sight that is too close in colour to what lies behind it, and every such edge of a number to call.
 * A field from edge to edge is painted as a border image, and is what lies behind as well.
 */
const HARD_TO_READ = `(() => {
  const rgb = (text) => (text.match(/rgba?\\([^)]+\\)/) ?? [''])[0].match(/[\\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]
  const light = (colour) => {
    const [r, g, b] = colour.map((one) => (one / 255 <= 0.04045 ? one / 255 / 12.92 : ((one / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (one, other) => {
    const [high, low] = [light(one), light(other)].sort((a, b) => b - a)
    return (high + 0.05) / (low + 0.05)
  }
  const behind = (one) => {
    if (!one) return [255, 255, 255]
    const { backgroundColor, borderImageSource } = getComputedStyle(one)
    const plain = rgb(backgroundColor)
    if ((plain[3] ?? 1) > 0.99) return plain
    if (borderImageSource.includes('gradient')) return rgb(borderImageSource)
    return behind(one.parentElement)
  }
  const found = []
  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (words.nextNode()) {
    const one = words.currentNode.parentElement
    const text = words.currentNode.data.trim()
    if (!text || !one.checkVisibility() || one.closest('.unseen, svg, script, style')) continue
    const by = ratio(rgb(getComputedStyle(one).color), behind(one))
    if (by < 4.5) found.push(text.slice(0, 40) + ' ' + by.toFixed(1))
  }
  for (const one of document.querySelectorAll('.call')) {
    if (!one.checkVisibility()) continue
    const by = ratio(rgb(getComputedStyle(one).borderTopColor), behind(one.parentElement))
    if (by < 3) found.push('the edge of ' + one.innerText + ' ' + by.toFixed(1))
  }
  return found
})()`

it('every word can be read, also the helplines once "Need help?" is open', async () => {
  const play = played()
  const { origin, arjun, other, told } = play
  await other.open(`${origin}/`)
  await other.taps('help.need')
  expect(await other.says('help.need')).toContain('112')
  expect.soft(await other.tab.run(HARD_TO_READ), 'the first page').toEqual([])
  await told('Kamala', 'can read whom to call on the first page')

  const { circle } = await arjunAndPaati(play)
  const inIt = ['', '/care', '/invite', '/who'].map((page) => `/circles/${circle.id}${page}`)
  for (const path of [
    '/',
    '/ask',
    '/post',
    '/me',
    '/just-me',
    '/new',
    '/me/reports',
    '/children',
    ...inIt,
    '/nowhere',
  ]) {
    await arjun.open(origin + path)
    await arjun.sees('help.need')
    await new Promise((resolve) => setTimeout(resolve, 700))
    await arjun.taps('help.need')
    expect.soft(await arjun.tab.run(HARD_TO_READ), path).toEqual([])
  }
  await told('Arjun', 'can read whom to call')
}, 120_000)

type Phone = Played['arjun']

/** Until nothing new has come for a moment. Then opens whatever folds. */
const OPENS = `(async () => {
  const rests = async () => {
    for (let last = '', calm = 0; calm < 3; ) {
      const now = document.body.innerText + document.documentElement.scrollHeight
      calm = now === last ? calm + 1 : 0
      last = now
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
  await rests()
  for (const one of document.querySelectorAll('details')) one.open = true
  await rests()
})()`

/** As when an answer comes late: a hand’s breadth more above the bar. */
const GROWS = `(() => {
  const more = document.createElement('div')
  more.style.height = '120px'
  document.querySelector('main').append(more)
  return more.getBoundingClientRect().height
})()`

async function measures(phone: Phone, page: string): Promise<string[]> {
  await phone.tab.run(OPENS)
  const { count, words, bad } = await readsEverything(phone.tab)
  await played().told(phone === played().arjun ? 'Arjun' : 'Appa', `reads ${page.replace(/[0-9a-f-]{32,}/gu, '')}`)
  expect(count, page).toBeGreaterThan(2)
  // On a page for a child there is nobody to call.
  if (!page.startsWith('child view')) expect(words, page).toContain('14416')
  return bad.map((one) => `${page}: ${one}`)
}

/** Opens each page, taps what has to be tapped there, and gives back everything that can't be read on any of them. */
async function goesThrough(phone: Phone, pages: readonly (readonly [path: string, sees: string, ...taps: string[]])[]) {
  const bad: string[] = []
  for (const [path, step, ...taps] of pages) {
    await phone.open('about:blank')
    await phone.open(played().origin + path)
    await phone.sees(step)
    for (const tap of taps) await phone.taps(tap)
    bad.push(...(await measures(phone, [path, ...taps].join(' '))))
  }
  return bad
}

describe('as it is painted, with everything open that folds, and the signs too', () => {
  let family: { circle: string; child: string; thread: string; story: string; post: string; link: string }
  beforeAll(async () => {
    const { local, arjun, other } = played()
    const call = local.browser()
    must(await call('signIn', { email: ARJUN.email, password: ARJUN.password }))
    const [circle] = must(await call('seeCircles', {})).items
    if (!circle) throw new Error('He has a circle')
    const asks = (circleId: CircleId, tellerId: PersonId) =>
      ask(call, { circleId, tellerId, question: QUESTION, withoutJoining: true })
    const { thread, linkUrl } = must(await asks(circle.id, appaIn(circle)))
    await appaSends(local, linkUrl, madeUpRecording(), true)
    const story = await vi.waitFor(
      async () => {
        const { turns } = must(await call('seeThread', { threadId: thread.id }))
        const told = turns.find(({ kind }) => kind === 'story')
        if (!told) throw new Error('The story is not there yet')
        must(await call('confirmSpeaker', { turnId: told.id }))
        must(await call('directShow', { turnId: told.id, status: 'approved', keepScenes: [0, 1] }))
        return told.id
      },
      { timeout: 30_000, interval: 300 },
    )
    const child = must(await createChild(call, circle))
    await shelves(call, child.id, story)
    const wedding = { text: 'Amma and Appa got married', happened: { year: 1968, month: 9, day: 12 } }
    must(await createPost(call, { ...wedding, mediaIds: [], circleIds: [circle.id] }))
    const post = await writes(call, 'The mango tree is in flower', [circle])
    // Three circles, because each has a hill of another colour.
    const teller = { name: 'Lakshmi', callName: 'Amma', language: 'ta-IN' } as const
    must(await call('startCircle', { name: 'Neighbours', teller }))
    const cousins = must(await call('startCircle', { name: 'Cousins', teller }))
    const lakshmi = cousins.members.find(({ joined }) => !joined)
    if (!lakshmi) throw new Error('Lakshmi is not in this circle')
    const { linkUrl: link } = must(await asks(cousins.id, lakshmi.id))
    family = { circle: circle.id, child: child.id, thread: thread.id, story, post, link }
    for (const { tab } of [arjun, other])
      await tab.ask('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    await other.tab.ask('Network.clearBrowserCookies')
  }, 60_000)

  it('whoever has no account can read every word', async () => {
    const { origin, other } = played()
    const bad = await goesThrough(other, [
      ['/', 'sign-in.go'],
      ['/sign-up', 'sign-up.go'],
      ['/join', 'help.need'],
      ['/reset-password', 'help.need'],
      [family.link.slice(origin.length), 'answer.open'],
    ])
    await other.taps('answer.open')
    await other.taps('answer.record')
    await other.sees('answer.stop')
    await talks()
    await other.taps('answer.stop')
    await other.sees('answer.play-back')
    await other.taps('answer.ai-yes')
    bad.push(...(await measures(other, 'before he sends it')))
    expect(bad).toEqual([])
  }, 60_000)

  it.each([
    ['its own colours', 'var(--cream)', []],
    ['the colour of its ground', 'var(--night)', ['Home', 'Share', 'Circles']],
  ])('a page that grows while it is measured is measured anew, the bar in %s', async (_which, colour, hardToRead) => {
    const { origin, arjun } = played()
    await arjun.open('about:blank')
    await arjun.open(`${origin}/children/${family.child}`)
    await arjun.sees('child.hand-over')
    await arjun.tab.run(OPENS)
    await arjun.tab.run(`document.querySelectorAll('.bar a:not(.ask)').forEach((a) => (a.style.color = '${colour}'))`)
    let grown = 0
    const { bad } = await readsEverything({
      run: arjun.tab.run,
      ask: async (what, more) => {
        if (what === 'Page.captureScreenshot' && grown === 0) grown = (await arjun.tab.run(GROWS)) as number
        return arjun.tab.ask(what, more)
      },
    })
    expect(grown).toBeGreaterThan(0)
    // Its signs are named after the words beside them.
    expect(bad.filter((one) => !one.startsWith('the sign of')).map((one) => one.split(':')[0])).toEqual(hardToRead)
  })

  it('every language in the list of the globe can be read', async () => {
    const { origin, arjun } = played()
    await arjun.open(`${origin}/`)
    await arjun.sees('home.ask')
    await arjun.taps('language.open')
    await arjun.sees('language.choose')
    const { words, bad } = await readsEverything(arjun.tab, '.globe')
    expect(words).toContain('தமிழ்')
    expect(bad).toEqual([])
  })

  it('Arjun can read every word at home, in a circle, and of a story', async () => {
    const { circle, thread, post } = family
    const bad = await goesThrough(played().arjun, [
      ['/', 'home.ask'],
      ['/circles', 'circles.circle'],
      [`/circles/${circle}`, 'circle.card', 'circle.person'],
      [`/circles/${circle}/words`, 'help.need'],
      [`/circles/${circle}/delete`, 'delete.yes'],
      [`/circles/${circle}/aloud`, 'help.need'],
      [`/threads/${thread}`, 'puppets.open'],
      [`/posts/${post}`, 'thing.change', 'thing.change'],
      ['/ask', 'ask.who', 'ask.who', 'ask.write'],
      ['/post', 'post.way-write', 'post.way-write', 'post.circle', 'post.happened'],
    ])
    expect(bad).toEqual([])
  }, 60_000)

  it('and what is his own, and what is for a child', async () => {
    const { arjun } = played()
    const { child, story } = family
    const bad = await goesThrough(arjun, [
      ['/me', 'me.name'],
      ['/new', 'help.need'],
      ['/just-me', 'help.need'],
      ['/me/memory', 'memory.title'],
      ['/me/voice', 'help.need'],
      ['/me/ways-in', 'ways-in.new-password', 'ways-in.new-password'],
      ['/me/close', 'help.need'],
      ['/me/taken-out', 'help.need'],
      ['/me/blocked', 'help.need'],
      ['/me/deleted-circles', 'help.need'],
      ['/letters', 'help.need'],
      ['/talk', 'help.need'],
      ['/children', 'children.child', 'children.new'],
      [`/children/${child}/stories/${story}`, 'help.need'],
      [`/children/${child}`, 'child.hand-over'],
    ])
    await arjun.taps('child.hand-over')
    await choosesHowLong(arjun)
    await arjun.sees('view.open')
    bad.push(...(await measures(arjun, 'before he hands it over')))
    await arjun.taps('view.open')
    await arjun.sees('view.story')
    bad.push(...(await measures(arjun, 'child view')))
    await arjun.taps('view.story')
    await arjun.sees('view.play')
    bad.push(...(await measures(arjun, 'child view of a story')))
    expect(bad).toEqual([])
  }, 90_000)
})
