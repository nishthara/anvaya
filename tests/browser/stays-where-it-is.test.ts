import { beforeAll, expect, it, vi } from 'vitest'
import { setRole } from '../support/circles'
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

  await opens(`/circles/${circle.id}`)
  await paati.sees('circle.person')
  const appa = circle.members.find(({ joined }) => !joined)?.id ?? ''
  must(await call('changeMember', { circleId: circle.id, personId: appa, name: 'Raman Subramaniam' }))
  await expect.poll(says, WAITS).toContain('Subramaniam')
  expect(await moved()).toEqual([])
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
