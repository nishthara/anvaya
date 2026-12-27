import { beforeAll, expect, it, vi } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { setRole } from '../support/circles'
import { joins } from '../support/invitations'
import { finishMedia, startMedia } from '../support/media'
import { changeMemory, createMemory, put } from '../support/memories'
import { must } from '../support/people'
import { changePost, createPost, seeCircleTimeline } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { movesIn, watchesMoves } from './support/moves'
import { playsWithTwoPhones } from './support/two-phones'

// The other designs come once this one is locked.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('stays-where-it-is')
const WAITS = { timeout: 20_000 }

let family: Awaited<ReturnType<typeof arjunAndPaati>>
beforeAll(async () => {
  family = await arjunAndPaati(played())
  await watchesMoves(played().other.tab)
}, 90_000)

/** On Paati's phone, where somebody else changes what she looks at. */
const says = () => played().other.tab.run('document.body.innerText')
const moved = () => movesIn(played().other.tab)
const opens = (path: string) => played().other.open(played().origin + path)

/** What comes just after a touch counts as its result, so nothing would be seen moving then. */
const restsAFinger = () => new Promise((resolve) => setTimeout(resolve, 1000))

/** Whether the button for the new one is whole in sight where she is, without scrolling, and inside the place of the old one. */
const SHOWS_IT = `(() => {
  const button = document.querySelector('[data-step="thing.show-it"]')
  const [one, place] = [button, button.closest('.held')].map((box) => box.getBoundingClientRect())
  return [one.top >= 0 && one.bottom <= innerHeight, one.bottom <= place.bottom + 1, scrollY > 1000]
})()`

/** A real picture, taller than it is wide, as most from a phone. */
async function takesAPicture(): Promise<string> {
  const made = await played().arjun.tab.run(`(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 400 })
    canvas.getContext('2d').fillRect(0, 0, 300, 400)
    return canvas.toDataURL('image/jpeg').split(',')[1]
  })()`)
  const file = Buffer.from(String(made), 'base64')
  const about = { kind: 'picture', contentType: 'image/jpeg', bytes: file.length }
  const { mediaId, uploadUrl } = must(await startMedia(family.call, about))
  const headers = { 'content-type': 'image/jpeg' }
  expect((await fetch(uploadUrl, { method: 'PUT', body: new Uint8Array(file), headers })).ok).toBe(true)
  must(await finishMedia(family.call, mediaId))
  return mediaId
}

it('nothing below a post moves when its picture comes, nor when Arjun changes it', async () => {
  const { other: paati, told } = played()
  const { call, circle } = family
  const about = { circleIds: [circle.id], text: 'The first mango', mediaIds: [await takesAPicture()] }
  const { id: postId } = must(await createPost(call, about))
  await opens(`/posts/${postId}?in=${circle.id}`)
  await paati.sees('thing.file')
  await told('Kamala', 'sees a post with its picture')

  must(await changePost(call, postId, { text: `Of the year.${' It was sweeter than ever.'.repeat(12)}` }))
  await expect.poll(says, WAITS).toMatch(/This has changed|sweeter/u)
  expect(await moved()).toEqual([])
  // The old one goes at once, and the new one waits for her.
  expect(await says()).toContain('This has changed')
  expect(await says()).not.toContain('The first mango')
  await told('Kamala', 'reads that it has changed')
  await fitsLargeLetters(paati)
  await paati.taps('thing.show-it')
  await expect.poll(says).toContain('sweeter than ever')
  expect(await says()).toContain('Changed since')
}, 120_000)

it('Paati is far down in a long post when Arjun changes it, and sees that at once, also with large letters', async () => {
  const { other: paati, told } = played()
  const { call, circle } = family
  const long = (what: string) => Array.from({ length: 60 }, () => what).join('\n\n')
  const { id: postId } = must(await createPost(call, { circleIds: [circle.id], text: long('It rained on the way') }))
  await opens(`/posts/${postId}`)
  await expect.poll(says, WAITS).toContain('It rained')
  await paati.tab.run('window.scrollTo(0, document.body.scrollHeight / 2)')
  // Long enough after her scrolling.
  await new Promise((done) => setTimeout(done, 1000))
  must(await changePost(call, postId, { text: long('And then the sun came') }))
  await expect.poll(says, WAITS).toContain('This has changed')
  expect(await paati.tab.run(SHOWS_IT)).toEqual([true, true, true])
  expect(await moved()).toEqual([])
  await told('Kamala', 'sees far down that it has changed')
  await paati.needsLetters(24)
  await paati.holds(360, 640)
  expect(await paati.tab.run(SHOWS_IT)).toEqual([true, true, true])
  await paati.needsLetters(16)
  await paati.holds(390, 844)
  await paati.taps('thing.show-it')
  await expect.poll(says).toContain('the sun came')
}, 120_000)

it('nothing below a memory moves when Arjun changes it, and not when it had next to nothing in it', async () => {
  const { other: paati } = played()
  const { call, circle } = family
  const { id } = must(await createMemory(call, { title: 'The beech', circleIds: [circle.id] }))
  await opens(`/memories/${id}?in=${circle.id}`)
  await expect.poll(says, WAITS).toContain('The beech')
  await paati.sees('report.open')
  const things = [put('media', await takesAPicture())]
  const title = 'The beach, and the long way home in the rain without any towels'
  must(await changeMemory(call, id, { title, text: 'We swam until noon', happened: { year: 1962 }, things }))
  await expect.poll(says, WAITS).toMatch(/This has changed|until noon/u)
  expect(await moved()).toEqual([])
  await paati.holds(360, 640)
  await paati.needsLetters(24)
  expect(await paati.tab.run(SHOWS_IT)).toEqual([true, true, false])
  await paati.needsLetters(16)
  await paati.holds(390, 844)
  await paati.taps('thing.show-it')
  await paati.sees('thing.file')
  expect(await says()).toContain('until noon')
  expect(await moved()).toEqual([])
}, 120_000)

it('nothing on the page of a circle moves when Paati comes back to a card, nor when somebody gets a longer name', async () => {
  const { other: paati } = played()
  const { call, circle, paati: paatiCall } = family
  must(await createPost(call, { circleIds: [circle.id], text: 'The oldest of all, about the banyan tree' }))
  for (let day = 1; day <= 24; day += 1)
    must(await createPost(call, { circleIds: [circle.id], text: `Day ${String(day)}` }))
  const [oldest] = must(await seeCircleTimeline(paatiCall, circle, { limit: 50 })).items.slice(-1)
  await opens(`/circles/${circle.id}?at=${oldest?.id ?? ''}`)
  await expect.poll(says, WAITS).toContain('banyan')
  await expect.poll(() => paati.isThere('report.circle'), WAITS).toBe(true)
  expect(await moved()).toEqual([])

  // Also on a small phone, where a name has less room.
  const appa = circle.members.find(({ joined }) => !joined)?.id ?? ''
  for (const [width, name] of [
    [390, 'Raman Subramaniam'],
    [360, 'Raman Venkataraman'],
  ] as const) {
    must(await call('changeMember', { circleId: circle.id, personId: appa, name: 'Raman' }))
    await paati.holds(width, 700)
    await opens(`/circles/${circle.id}`)
    await paati.sees('circle.person')
    must(await call('changeMember', { circleId: circle.id, personId: appa, name }))
    await expect.poll(says, WAITS).toContain(name)
    expect(await moved()).toEqual([])
  }
  await paati.holds(390, 844)
}, 120_000)

it("nothing on somebody's open card moves when Paati may run the circle meanwhile, nor when she may not any more", async () => {
  const { other: paati } = played()
  const { call, circle, paati: paatiCall } = family
  const appa = circle.members.find(({ joined }) => !joined)?.id ?? ''
  const calledNow = (name: string) => call('changeMember', { circleId: circle.id, personId: appa, name })
  const runs = async (role: 'core' | 'member') =>
    must(await setRole(call, circle, must(await paatiCall('seeProfile', {})).id, role))
  const card = `[...document.querySelectorAll('[data-step="circle.person"]')].find((one) => one.innerText.includes('Raman')).click()`
  const isAbove = `document.querySelector('[data-step="invite.open"]').compareDocumentPosition(document.querySelector('[data-step="tag.open"]')) === 4`
  /** What she sees once the page has asked again: only the name says that it has. */
  const asksAgain = async (name: string) => {
    must(await calledNow(name))
    await expect.poll(says, WAITS).toContain(name)
  }
  must(await calledNow('Raman'))
  await opens(`/circles/${circle.id}`)
  await paati.sees('circle.person')
  await paati.tab.run(card)
  await paati.sees('report.person')
  await restsAFinger()
  await runs('core')
  await expect
    .poll(() => paati.tab.run(`document.querySelector('[data-step="invite.open"]') !== null`), WAITS)
    .toBe(true)
  expect(await moved()).toEqual([])
  expect(await paati.tab.run(isAbove)).toBe(false)
  expect(await paati.isThere('circle.about')).toBe(false)

  await paati.tab.run(card)
  await paati.tab.run(card)
  await paati.sees('circle.about')
  await opens(`/circles/${circle.id}`)
  await paati.sees('circle.person')
  expect(await paati.tab.run(isAbove)).toBe(true)
  await paati.tab.run(card)
  await paati.sees('circle.about')
  await restsAFinger()
  await runs('member')
  await asksAgain('Ramana')
  expect(await moved()).toEqual([])
  // She reads why it isn't possible any more, and not that something went wrong.
  await paati.taps('circle.about')
  await paati.types('circle.their-name', ' Iyer')
  await paati.taps('circle.about-save')
  await expect.poll(says).toContain('Only somebody who runs the circle can do this.')
  await opens(`/circles/${circle.id}`)
  await paati.sees('circle.person')
  expect(await paati.isThere('invite.open')).toBe(false)
}, 120_000)

it('"Leave this circle" stays where it is when Paati may run the circle meanwhile', async () => {
  const { other: paati, told } = played()
  const { call, circle, paati: paatiCall } = family
  await opens(`/circles/${circle.id}/care`)
  await paati.sees('care.leave')
  must(await setRole(call, circle, must(await paatiCall('seeProfile', {})).id, 'core'))
  await expect.poll(() => paati.isThere('care.person'), WAITS).toBe(true)
  await told('Kamala', 'may run the circle now')
  expect(await moved()).toEqual([])
}, 120_000)

it("nothing on Appa's open card moves when he joins meanwhile, and Arjun reads why he can't correct his name", async () => {
  const { origin, local, arjun } = played()
  const { call, circle } = family
  const hears = () => arjun.tab.run('document.body.innerText')
  const { members } = must(await call('seeCircle', { circleId: circle.id }))
  const personId = members.find(({ joined }) => !joined)?.id
  if (!personId) throw new Error('Appa has joined already')
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who: { kind: 'already_here', personId } }))
  await watchesMoves(arjun.tab)
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.sees('circle.person')
  await arjun.tab.run(
    `[...document.querySelectorAll('[data-step="circle.person"]')].find((one) => one.innerText.includes('Not joined')).click()`,
  )
  await arjun.sees('circle.about')
  await restsAFinger()
  const appa = { email: 'appa@example.com', password: 'filter-coffee-7' }
  must(await joins(local.browser(), linkTokenIn(linkUrl ?? ''), appa))
  await expect.poll(hears, WAITS).not.toContain('Not joined')
  expect(await movesIn(arjun.tab)).toEqual([])
  await arjun.taps('circle.about')
  await arjun.types('circle.their-name', ' Iyer')
  await arjun.taps('circle.about-save')
  await expect.poll(hears).toContain('They have joined since')
}, 120_000)
