import type { Entry } from '@anvaya/shared'
import { expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { send } from '../support/circles'
import { asks, tells } from '../support/conversations'
import { joins } from '../support/invitations'
import { seeLetter, writeTo } from '../support/letters'
import { createMemory } from '../support/memories'
import { ARJUN, must } from '../support/people'
import { createPost, unsharePost } from '../support/timelines'
import { fitsLargeLetters } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('just-me')
const MEERA = { email: 'meera@example.com', password: 'jasmine-1996' }
const SOON = { timeout: 20_000 }

it('Arjun has a page of his own before any circle, and adds what he wants to keep', async () => {
  const { origin, local, arjun, told } = played()
  const call = local.browser()
  const me = must(await call('signUp', ARJUN))
  await signsIn({ origin, arjun })
  const words = () => arjun.tab.run('document.body.innerText')
  const where = () => arjun.tab.run('location.pathname')
  const opensJustMe = async () => {
    await arjun.open(`${origin}/`)
    await arjun.taps('just-me.open')
    await arjun.sees('post.open-only-me')
    expect(await where()).toBe('/just-me')
  }

  await opensJustMe()
  expect(await words()).toContain('Only you see what is here.')
  expect(await words()).toContain('Nothing is here yet.')
  await fitsLargeLetters(arjun)
  await told('Arjun', 'has a page of his own, and no circle yet')

  const circle = must(await call('startCircle', { name: 'Raman family' }))
  const who = { kind: 'new' as const, name: 'Meera', callName: 'Meera', language: 'en-IN' as const }
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who }))
  const hers = local.browser()
  must(await joins(hers, linkTokenIn(linkUrl ?? ''), MEERA))
  const meera = { call: hers, id: must(await hers('seeProfile', {})).id }
  const { id: rain } = must(await createPost(hers, { circleIds: [circle.id], text: 'Rain, at last' }))
  must(await createPost(hers, { circleIds: [circle.id], text: 'Mangoes for everybody' }))
  must(await createMemory(call, { circleIds: [], title: 'Her first word' }))

  await opensJustMe()
  await expect.poll(words, SOON).toContain('Her first word')
  expect(await words()).not.toMatch(/Rain, at last|Mangoes/u)

  // He is told before he adds it that it may go, and afterwards that nobody learns of it.
  await arjun.open(`${origin}/posts/${rain}?in=${circle.id}`)
  expect(await arjun.says('just-me.may-go')).toContain('it goes from Just me too')
  await told('Arjun', 'sees that he can keep it for himself')
  await arjun.taps('just-me.add')
  await arjun.sees('just-me.is-in')
  expect(await arjun.says('just-me.is-in')).toContain('Nobody is told')
  await fitsLargeLetters(arjun)
  await opensJustMe()
  await expect.poll(words, SOON).toContain('Rain, at last')
  expect(await words()).toContain('From Raman family')
  expect(await words()).not.toContain('Mangoes')
  await fitsLargeLetters(arjun)
  await told('Arjun', 'finds it in Just me, and not what he left in the circle')

  // What she writes only to him stays his, also when he leaves. So nothing is said of its going.
  const letter = must(await writeTo(hers, circle, me, 'Only for you')).id
  await expect.poll(async () => (await seeLetter(call, letter)).ok, SOON).toBe(true)
  await arjun.open(`${origin}/letters/${letter}`)
  await arjun.sees('just-me.add')
  expect(await arjun.isThere('just-me.may-go')).toBe(false)
  await fitsLargeLetters(arjun)
  await arjun.taps('just-me.add')
  expect(await arjun.says('just-me.is-in')).toContain('Nobody is told')
  await opensJustMe()
  await expect.poll(words, SOON).toContain('Only for you')
  expect(await words()).toContain('Between the two of you')
  expect(await words()).not.toContain('In none of your circles now')
  await told('Arjun', 'keeps a letter that only he got')

  // His own stays his, too.
  const { id: own } = must(await createPost(call, { circleIds: [circle.id], text: 'A new lamp' }))
  await arjun.open(`${origin}/posts/${own}?in=${circle.id}`)
  await arjun.sees('just-me.add')
  expect(await arjun.isThere('just-me.may-go')).toBe(false)
  await opensJustMe()
  await expect.poll(words, SOON).toContain('Rain, at last')

  // She takes it back while he is looking.
  must(await unsharePost(hers, rain, circle))
  await expect.poll(words, SOON).not.toContain('Rain, at last')
  expect(await words()).toContain('Her first word')

  // A story, in and out again.
  const thread = await asks({ call: hers, id: meera.id }, circle, { id: me.id })
  await tells({ call, id: me.id }, meera, thread)
  await arjun.open(`${origin}/threads/${thread.id}`)
  await arjun.taps('just-me.add')
  await arjun.sees('just-me.take-out')
  await told('Arjun', 'has added a story')
  await opensJustMe()
  await expect.poll(words, SOON).toContain('What did you see?')
  await arjun.taps('circle.card')
  await arjun.taps('just-me.take-out')
  await arjun.sees('just-me.is-out')
  await arjun.taps('go.back')
  await expect.poll(where).toBe('/just-me')
  await arjun.sees('circle.card')
  expect(await words()).not.toContain('What did you see?')
  // In the circle everything is as it was, with her letter to him as well (11.20).
  const { items } = must(await send<{ items: Entry[] }>(hers, 'seeCircleTimeline', { circleId: circle.id }))
  expect(items.map(({ kind }) => kind).sort()).toEqual(['letter', 'post', 'post', 'question'])
}, 240_000)
