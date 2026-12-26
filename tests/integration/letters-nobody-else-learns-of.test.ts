import { contract } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPosting } from '../../web/src/flows/posting'
import type { When } from '../../web/src/flows/sharing'
import type { PutFile } from '../../web/src/recording/outbox'
import { NOTHING, waitIsOver } from '../support/calm'
import { createChild } from '../support/children'
import { relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { has, letterWorld, removeLetter, seeLetter, takeBack, twoWriters } from '../support/letters'
import type { LetterWorld, Writers } from '../support/letters'
import { jpeg } from '../support/made/jpeg'
import { seeMedia } from '../support/media'
import { must } from '../support/people'

/** A letter to one person, sent from the page itself, while Kavya looks at all there is to look at. */
vi.setConfig({ testTimeout: 60_000 })

const HIDDEN = { ok: false, error: 'not_found' }
let world: LetterWorld
let family: Writers
let kavya: Someone

beforeEach(async () => {
  world = await letterWorld('2027-01-10T06:00:00Z', { shareWaitMinutes: 10 })
  vi.useFakeTimers({ now: world.clock.now(), toFake: ['Date'] })
  family = await twoWriters(world)
  kavya = await relativeIn(world, family.circle, 'Kavya')
})
afterEach(() => {
  vi.useRealTimers()
  expect(world.problems).toEqual([])
})

const put: PutFile = async (url, file) => {
  world.upload(url, new Uint8Array(await file.arrayBuffer()))
  return true
}

/** Every address that can be asked with no more than a circle or a person in it, as the bytes that come back. */
async function allThatShows({ call }: Someone): Promise<Record<string, string>> {
  const { circle, arjun, meera } = family
  const cookie = world.cookieOf(call)
  const paths = Object.values(contract)
    .filter(({ method }) => method === 'GET')
    .flatMap(({ path }) =>
      [arjun, meera].map(({ id }) => path.replace(':circleId', circle.id).replace(':personId', id)),
    )
    .filter((path) => !path.includes(':'))
  const orders = ['/me/timeline', `/circles/${circle.id}/timeline`, '/letters'].map((path) => `${path}?order=happened`)
  const seen: Record<string, string> = {}
  for (const path of new Set([...paths, ...orders])) {
    const answer = await world.send('GET', path, { cookie })
    // Where they are in the changes is written anew each time, and says nothing. What it leads to is asked for below.
    seen[path] = `${String(answer.status)} ${(await answer.text()).replace(/"next":"[^"]+"/u, '"next":""')}`
  }
  return seen
}

async function writesTo(reader: Someone, words: string, when: When, childId?: string): Promise<string> {
  const { arjun, circle } = family
  const start = { circleId: circle.id, personId: reader.id, childId }
  const flow = createPosting({ call: arjun.call, put, listen: fakeMicrophone().listen, sound: fakeSound, start })
  await flow.open()
  flow.write(words)
  flow.when(when)
  flow.add([new File([Uint8Array.from(jpeg())], 'mango.jpg', { type: 'image/jpeg' })], 'picture')
  await flow.send()
  const now = flow.now()
  flow.close()
  const [thing] = now.show === 'shared' ? now.things : []
  if (thing?.kind !== 'letter') throw new Error(`No letter went: ${JSON.stringify(now)}`)
  return thing.id
}

it('tells somebody else in the circle nothing: no list, no count and no time changes', async () => {
  const { arjun, meera, circle } = family
  const child = must(await createChild(arjun.call, circle))
  await world.settle()
  const before = await allThatShows(kavya)
  // Or this would look at nothing.
  const lists = Object.entries(before).filter(([, answer]) => answer.startsWith('200 '))
  expect(lists.length).toBeGreaterThan(15)
  for (const path of [
    '/letters',
    '/envelopes',
    '/me/timeline',
    '/me/news',
    '/circles',
    `/circles/${circle.id}/timeline`,
  ])
    expect(before[path]).toMatch(/^200 /u)
  const since = must(await kavya.call('seeChanges', {})).next
  const mails = world.email.sent.length

  const ids = [
    await writesTo(meera, 'Happy birthday now', { is: 'now' }),
    await writesTo(meera, 'Happy birthday on the day', { is: 'day', day: '2027-01-14' }),
    await writesTo(meera, 'Happy birthday by post', { is: 'slow_post' }),
    await writesTo(meera, 'A drawing for you', { is: 'now' }, child.id),
  ]
  await world.settle()
  expect(await has(meera.call)).toMatchObject({ letters: ['Happy birthday now'] })
  expect(await allThatShows(kavya)).toEqual(before)

  // An open screen isn't even told that something is new.
  expect(must(await kavya.call('seeChanges', { since }))).toMatchObject(NOTHING)

  // Nor once the one for a child has opened.
  await waitIsOver(world)
  await world.settle()
  // Time passes here by moving what is saved back, and so this one too.
  before['/me/agreement'] = expect.stringMatching(/^200 /u) as string
  expect((await has(meera.call)).letters).toContain('A drawing for you')
  expect(await allThatShows(kavya)).toEqual(before)
  expect(must(await kavya.call('seeChanges', { since }))).toMatchObject(NOTHING)

  world.clock.pass({ days: 7 })
  await world.settle()
  expect((await has(meera.call)).letters).toEqual(
    expect.arrayContaining(['Happy birthday by post', 'Happy birthday on the day']),
  )
  expect(await allThatShows(kavya)).toEqual(before)

  for (const id of ids) {
    const { media } = must(await seeLetter(arjun.call, id))
    expect(media).toHaveLength(1)
    for (const look of [seeLetter, takeBack, removeLetter]) expect(await look(kavya.call, id)).toEqual(HIDDEN)
    expect(await seeMedia(kavya.call, media[0]?.id ?? '')).toEqual(HIDDEN)
  }
  const to = world.email.sent.slice(mails).map((mail) => mail.to)
  expect(to).not.toContain('kavya@example.com')
  expect(new Set(to).size).toBeLessThanOrEqual(1)
})
