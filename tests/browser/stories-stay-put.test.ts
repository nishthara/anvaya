import { errorBody } from '@anvaya/shared'
import type { Circle, Turn } from '@anvaya/shared'
import { beforeAll, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { asks, handOver, says, seeGathering } from '../support/gatherings'
import { joins } from '../support/invitations'
import { wav } from '../support/made/wav'
import { finishMedia, startMedia } from '../support/media'
import { arjunStartsACircle, must, PAATI, PAATI_LOGIN } from '../support/people'
import { lendVoice, statusOf, takeVoiceBack } from '../support/readings'
import { signsInWith } from './support/family'
import { asksAnswersListens } from './support/play'
import type { Tab } from './support/chrome'
import { playsWithTwoPhones } from './support/two-phones'

// The other designs come once this one is locked.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('stories-stay')
const SOON = { timeout: 30_000 }

let circle: Circle
let arjuns: Call
let paatis: Call
let recorded: Turn
beforeAll(async () => {
  const { origin, local, arjun, other } = played()
  ;({ arjun: arjuns, circle } = await arjunStartsACircle(local))
  await asksAnswersListens({ origin, arjun, appa: other })
  const [thread] = must(await arjuns('seeThreads', { circleId: circle.id })).items
  const { turns } = must(await arjuns('seeThread', { threadId: thread?.id as never }))
  const story = turns.find(({ kind }) => kind === 'story')
  if (!story) throw new Error('Appa told nothing')
  recorded = story

  const { linkUrl } = must(await arjuns('invite', { circleId: circle.id, who: { kind: 'new', ...PAATI } }))
  paatis = local.browser()
  must(await joins(paatis, linkTokenIn(linkUrl ?? ''), PAATI_LOGIN))
  await signsInWith(other, origin, PAATI_LOGIN.email, PAATI_LOGIN.password)
}, 120_000)

const readsOn = (tab: Tab) => tab.run('document.body.innerText')
/** Where everything stands that can be tapped now. */
const places = (tab: Tab) =>
  tab.run(`Object.fromEntries([...document.querySelectorAll('main :is(button, a, summary, input)[data-step]')]
    .filter((one) => one.checkVisibility({ visibilityProperty: true }))
    .map((one, n, all) => {
      const { step } = one.dataset
      const { left, top } = one.getBoundingClientRect()
      const nth = all.slice(0, n).filter((other) => other.dataset.step === step).length
      return [step + ' ' + nth, [left + scrollX, top + scrollY].map(Math.round)]
    }))`) as Promise<Record<string, unknown>>

/** Nothing that was there before and still is has another place now. Gives back what is there, to be sure of it. */
async function expectStill(tab: Tab, before: Record<string, unknown>): Promise<string[]> {
  const now = await places(tab)
  const both = Object.keys(now).filter((step) => step in before)
  const only = (all: Record<string, unknown>) => Object.fromEntries(both.map((step) => [step, all[step]]))
  expect(only(now)).toEqual(only(before))
  return both
}

const AFTER_ALL_STORIES = /^(gathering|listen\.ask-next)/
/** "Arjun is waiting for you" stands before the button for the title. */
const waitsAbove = (tab: Tab) => {
  const top = (step: string) => `document.querySelector('[data-step="${step}"]').getBoundingClientRect().top`
  return tab.run(`${top('gathering.waits')} < ${top('title.open')}`)
}

it('a story of Paati is hidden and shown again while she looks at it', async () => {
  const { origin, other: paati, told } = played()
  const { id } = must(await paatis('seeProfile', {}))
  const { thread } = must(await asks(arjuns, circle, { id }, 'Which bus did you take to school?'))
  const story = await says(paatis, thread.id, 'The number 12, and it was always late.')
  must(await arjuns('confirmSpeaker', { turnId: story.id }))
  const at = { circleId: circle.id, turnId: story.id }

  await paati.open(`${origin}/threads/${thread.id}`)
  await paati.sees('gathering.add-side')
  const open = await places(paati.tab)
  must(await arjuns('takeOutStory', at))
  await expect.poll(() => paati.isThere('story.hidden'), SOON).toBe(true)
  expect(await paati.isThere('gathering.add-side')).toBe(false)
  expect(await expectStill(paati.tab, open)).toEqual(
    expect.arrayContaining(['say-to.open 0', 'mine.delete 0', 'gathering.new-story 0']),
  )
  await told('Kamala', 'reads at the end that it is hidden')
  must(await arjuns('showStoryAgain', at))
  await expect.poll(() => paati.isThere('story.hidden'), SOON).toBe(false)
  expect(await expectStill(paati.tab, open)).toContain('gathering.add-side 0')

  must(await arjuns('takeOutStory', at))
  await paati.open(`${origin}/`)
  await paati.sees('home.ask')
  await paati.open(`${origin}/threads/${thread.id}`)
  await paati.sees('story.contact')
  const hidden = await places(paati.tab)
  await told('Kamala', 'finds it hidden')
  must(await arjuns('showStoryAgain', at))
  await expect.poll(() => paati.isThere('story.back'), SOON).toBe(true)
  expect(await paati.isThere('story.contact')).toBe(false)
  expect(await expectStill(paati.tab, hidden)).toContain('say-to.open 0')
  await told('Kamala', 'reads that it is back')
}, 120_000)

/**
 * There before the page is. The sound isn't ready until `ready`, nobody hears of the puppets until `letGo()`, and with
 * `withoutWords` every page starts with a story that is still being written down.
 */
const HELD_BACK = `{
  const real = window.fetch
  const until = new Promise((letGo) => { window.letGo = letGo })
  window.fetch = async (...asked) => {
    const { pathname } = new URL(asked[0].url ?? asked[0], location.href)
    if (pathname.endsWith('/recording') && !window.ready)
      return Response.json(${JSON.stringify(errorBody('still_working'))}, { status: 409 })
    if (pathname.endsWith('/show')) await until
    const answer = await real(...asked)
    if (!pathname.endsWith('/gathering') || window.written || !sessionStorage.withoutWords) return answer
    const said = JSON.stringify(await answer.json(), (key, value) =>
      key === 'understanding' && value ? { ...value, status: 'waiting', transcript: null } : value)
    return new Response(said, { status: answer.status, headers: { 'content-type': 'application/json' } })
  }
}`

/** A phone that plays only right after a tap. */
const REFUSES_ONCE = `{
  const { prototype } = HTMLMediaElement
  const real = prototype.play
  window.ready = true
  prototype.play = () => {
    prototype.play = real
    return Promise.reject(new DOMException('No', 'NotAllowedError'))
  }
}`

/** With an account, so that she can be asked instead of somebody else. */
async function meeraJoins() {
  const who = { kind: 'new', name: 'Meera', callName: 'Meera', language: 'ta-IN' } as const
  const { linkUrl } = must(await arjuns('invite', { circleId: circle.id, who }))
  const login = { email: 'meera@example.com', password: 'murukku-1996' }
  return must(await joins(played().local.browser(), linkTokenIn(linkUrl ?? ''), login))
}

it('Arjun asks Paati something else while she has her story open', async () => {
  const { origin, other: paati, told } = played()
  const { id } = must(await paatis('seeProfile', {}))
  const { thread } = must(await asks(arjuns, circle, { id }, 'Where did you two meet?'))
  const story = await says(paatis, thread.id, 'At the bus stop, in the rain.')
  must(await arjuns('confirmSpeaker', { turnId: story.id }))

  await paati.open(`${origin}/threads/${thread.id}`)
  await paati.sees('gathering.add-side')
  const open = await places(paati.tab)
  const { id: gatheringId } = must(await seeGathering(arjuns, thread.id))
  const paid = must(await asks(arjuns, circle, { id }, 'Who paid for the bus?', { gatheringId })).thread
  await expect.poll(() => paati.isThere('gathering.waits'), SOON).toBe(true)
  // The question itself stands below the story, and moves only what comes after it.
  const above = Object.fromEntries(Object.entries(open).filter(([step]) => !AFTER_ALL_STORIES.test(step)))
  expect(await expectStill(paati.tab, above)).toEqual(expect.arrayContaining(['title.open 0', 'mine.delete 0']))
  expect(await waitsAbove(paati.tab)).toBe(false)
  await told('Kamala', 'finds below that Arjun waits')

  const rained = must(await asks(arjuns, circle, { id }, 'Did it rain for long?', { gatheringId })).thread
  await paati.open(`${origin}/threads/${thread.id}`)
  await paati.sees('gathering.waits')
  expect(await waitsAbove(paati.tab)).toBe(true)
  await told('Kamala', 'finds it above everything else when she comes back')

  // Two waited when she opened it. Once the first is asked of Meera instead, the second has its place.
  const leadsTo = () => paati.tab.run(`document.querySelector('[data-step="gathering.waits"] a').pathname`)
  expect(await leadsTo()).toBe(`/threads/${paid.id}/tell`)
  must(await handOver(arjuns, paid.id, await meeraJoins()))
  const waits = async () => must(await seeGathering(paatis, thread.id)).waitingFor.map(({ threadId }) => threadId)
  await expect.poll(waits, SOON).toEqual([rained.id])
  // Her page isn't told of that, and looks once a minute. A third question makes it look now.
  must(await asks(arjuns, circle, { id }, 'Which bus was it?', { gatheringId }))
  await expect.poll(leadsTo, SOON).toBe(`/threads/${rained.id}/tell`)
  expect(await waitsAbove(paati.tab)).toBe(true)
}, 120_000)

it('the words of a new story come while Arjun looks at it, and what is below stays', async () => {
  const { origin, arjun, told } = played()
  await arjun.tab.ask('Page.enable')
  const { identifier } = (await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: HELD_BACK })) as {
    identifier: string
  }
  await arjun.tab.run('sessionStorage.withoutWords = 1')
  await arjun.open(`${origin}/threads/${recorded.threadId}`)
  await expect.poll(() => readsOn(arjun.tab), SOON).toContain('being written down')
  await arjun.tab.run(REFUSES_ONCE)
  await arjun.taps('listen.play')
  await expect.poll(() => readsOn(arjun.tab), SOON).toContain('Tap once more')
  const waiting = await places(arjun.tab)
  await arjun.tab.run('window.written = true')
  await expect.poll(() => readsOn(arjun.tab), SOON).not.toContain('being written down')
  expect(await expectStill(arjun.tab, waiting)).toEqual(expect.arrayContaining(['story.read 0', 'say-to.open 0']))
  await told('Arjun', 'can read along now, and nothing has moved')
  expect(await arjun.isThere('words.word')).toBe(false)
  await arjun.taps('listen.play')
  await arjun.sees('words.word')
  await told('Arjun', 'plays it, and the words with it')
  await arjun.tab.run('sessionStorage.clear()')
  await arjun.tab.ask('Page.removeScriptToEvaluateOnNewDocument', { identifier })
}, 120_000)

it('the words of a story stay where they are once its sound is ready, and a shelf when the puppets turn up', async () => {
  const { origin, arjun, told } = played()
  const child = must(await createChild(arjuns, circle))
  await expect
    .poll(async () => must(await arjuns('seeShow', { turnId: recorded.id })).status, { timeout: 15_000 })
    .toBe('preview')
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: HELD_BACK })

  await arjun.open(`${origin}/threads/${recorded.threadId}`)
  await arjun.taps('listen.play')
  await expect.poll(() => readsOn(arjun.tab), SOON).toContain('is being made ready')
  await arjun.sees('words.word')
  await arjun.sees('shelf.choose')
  const waiting = await places(arjun.tab)
  await arjun.tab.run('window.ready = true')
  await expect.poll(() => readsOn(arjun.tab), SOON).not.toContain('is being made ready')
  expect(await expectStill(arjun.tab, waiting)).toContain('words.word 0')
  await told('Arjun', 'hears it, and the words stay')

  expect(await arjun.isThere('puppets.open')).toBe(false)
  await arjun.tab.run('window.letGo()')
  await expect.poll(() => arjun.isThere('puppets.open'), SOON).toBe(true)
  expect(await expectStill(arjun.tab, waiting)).toEqual(expect.arrayContaining(['story.read 0', 'say-to.open 0']))
  await told('Arjun', 'finds the puppets, and nothing has moved')

  await arjun.open(`${origin}/children/${child.id}/stories/${recorded.id}`)
  await arjun.sees('shelf.title')
  const early = await places(arjun.tab)
  expect(await arjun.isThere('puppets.first')).toBe(false)
  await arjun.tab.run('window.letGo()')
  await expect.poll(() => arjun.isThere('puppets.first'), SOON).toBe(true)
  expect(await expectStill(arjun.tab, early)).toEqual(expect.arrayContaining(['shelf.title 0', 'shelf.look 0']))
  await told('Arjun', 'is told about the puppets below')

  must(await arjuns('directShow', { turnId: recorded.id, status: 'approved', keepScenes: [0, 1] }))
  await arjun.open(`${origin}/threads/${recorded.threadId}`)
  await arjun.sees('shelf.choose')
  const unseen = await places(arjun.tab)
  await arjun.tab.run('window.letGo()')
  await expect.poll(() => arjun.isThere('puppets.open'), SOON).toBe(true)
  expect(await expectStill(arjun.tab, unseen)).toEqual(expect.arrayContaining(['story.read 0', 'say-to.open 0']))
  await arjun.tab.run('window.ready = true')
  await arjun.taps('listen.play')
  await arjun.sees('puppets.stage')
  await told('Arjun', 'plays it, and the puppets with it')
  must(await arjuns('directShow', { turnId: recorded.id, status: 'off', keepScenes: [0, 1] }))
}, 120_000)

it('Paati takes her voice back while Arjun chooses one', async () => {
  const { origin, arjun, told } = played()
  const sample = wav(10)
  const kind = { kind: 'voice_sample', contentType: 'audio/wav', bytes: sample.length }
  const { mediaId, uploadUrl } = must(await startMedia(paatis, kind))
  const sent = await fetch(uploadUrl, { method: 'PUT', body: sample, headers: { 'content-type': 'audio/wav' } })
  expect(sent.ok).toBe(true)
  must(await finishMedia(paatis, mediaId))
  await expect.poll(() => statusOf(paatis, mediaId), SOON).toBe('ready')
  must(await lendVoice(paatis, mediaId, [circle]))

  await arjun.open(`${origin}/circles/${circle.id}/aloud`)
  await arjun.taps('aloud.tale')
  await arjun.sees('aloud.voice')
  const before = await places(arjun.tab)
  must(await takeVoiceBack(paatis))
  await expect.poll(() => arjun.isThere('aloud.lent'), SOON).toBe(false)
  expect(await expectStill(arjun.tab, before)).toEqual(
    expect.arrayContaining(['voice.open 0', 'aloud.standard 0', 'aloud.ask 0']),
  )
  await told('Arjun', 'has only the standard voice left')
}, 120_000)
