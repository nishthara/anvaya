import { expect, it, vi } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { joins } from '../support/invitations'
import { allowChild, askParent, becomeParent } from '../support/parents'
import { arjunStartsACircle, must } from '../support/people'
import { seeChildPosts, seePost, seeTimeline } from '../support/timelines'
import { fitsLargeLetters, signsInWith } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

// The other design comes once this one is locked.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const LAKSHMI = { name: 'Lakshmi', email: 'lakshmi@example.com', password: 'jasmine-1996', language: 'en-IN' } as const
// With an admin, the database outlives the days that pass.
const played = playsWithTwoPhones('only-me', { admin: LAKSHMI })
const MEERA = { email: 'meera@example.com', password: 'jasmine-1996' }
const SOON = { timeout: 10_000 }
const ONLY_ME = 'Only you have this'

it('Arjun says something about his child only for himself, and shares it days later', async () => {
  const { origin, local, arjun, other: meera, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const who = { kind: 'new' as const, name: 'Meera', callName: 'Meera', language: 'en-IN' as const }
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who }))
  const hers = local.browser()
  must(await joins(hers, linkTokenIn(linkUrl ?? ''), MEERA))
  const child = must(await createChild(call, circle))
  must(await allowChild(call, child.id, circle))
  must(await askParent(call, child.id, must(await hers('seeProfile', {}))))
  must(await becomeParent(hers, child.id, [circle]))
  await signsIn({ origin, arjun })
  await signsInWith(meera, origin, MEERA.email, MEERA.password)
  const words = () => arjun.tab.run('document.body.innerText')
  const isOn = (step: string) =>
    arjun.tab.run(`document.querySelector('[data-step="${step}"]').getAttribute('aria-pressed')`)

  // From anywhere else, nobody is chosen.
  await arjun.open(`${origin}/post`)
  await arjun.sees('post.only-me')
  expect([await isOn('post.only-me'), await isOn('post.circle')]).toEqual(['false', 'false'])
  await arjun.taps('post.only-me')
  await arjun.taps('post.circle')
  expect([await isOn('post.only-me'), await isOn('post.circle')]).toEqual(['false', 'true'])
  await arjun.taps('post.only-me')
  expect([await isOn('post.only-me'), await isOn('post.circle')]).toEqual(['true', 'false'])

  await arjun.open(`${origin}/me/timeline`)
  await arjun.taps('post.open-only-me')
  await arjun.sees('post.only-me')
  expect(await isOn('post.only-me')).toBe('true')
  await arjun.taps('post.way-say')
  await arjun.taps('post.record')
  await arjun.sees('post.stop')
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await arjun.taps('post.stop')
  await arjun.sees('post.play-back')
  await arjun.taps('post.child')
  expect(await arjun.says('post.for-me')).toContain('Only you will have it.')
  expect(await words()).not.toMatch(/reads the nickname|ten minutes|When should they get it/u)
  expect(await arjun.isThere('post.when-now')).toBe(false)
  expect(await arjun.isThere('post.happened')).toBe(true)
  expect(await arjun.says('post.send')).toBe('Keep it')
  await told('Arjun', 'says something about Kuttima only for himself')
  await fitsLargeLetters(arjun)
  await arjun.taps('post.send')
  await arjun.sees('post.done')
  expect(await arjun.tab.run('document.querySelector("h1").innerText')).toBe(ONLY_ME)
  expect(await arjun.isThere('calm.opens')).toBe(false)
  await told('Arjun', 'has kept it')
  await arjun.taps('post.back')
  await arjun.sees('circle.card')
  expect(await arjun.says('timeline.who')).toContain(ONLY_ME)
  await told('Arjun', 'finds it in his time')

  const [entry] = must(await seeTimeline(call)).items
  const postId = entry?.id ?? ''
  const nothingForMeera = async () => {
    expect((await seePost(hers, postId)).ok).toBe(false)
    expect(must(await seeChildPosts(hers, child.id)).items).toEqual([])
    expect(JSON.stringify(must(await seeTimeline(hers)))).not.toContain(postId)
  }
  await nothingForMeera()
  await meera.open(`${origin}/me/timeline`)
  await meera.sees('timeline.find')
  expect(await meera.isThere('circle.card')).toBe(false)
  await meera.open(`${origin}/circles/${circle.id}`)
  await meera.sees('post.open')
  expect(await meera.isThere('circle.card')).toBe(false)
  await told('Meera', 'sees nothing')

  await local.restartsAfter("update post set created_at = created_at - interval '3 days'")
  await arjun.open(`${origin}/me/timeline`)
  await arjun.taps('circle.card')
  await arjun.taps('thing.circle')
  await arjun.sees('calm.warning')
  expect(await arjun.says('calm.warning')).toContain('Meera will see it')
  await told('Arjun', 'is told days later who will see it')
  await arjun.taps('calm.share')
  // What is for a child still waits.
  await arjun.sees('calm.opens')
  await nothingForMeera()
  await told('Arjun', 'has shared it')
}, 240_000)

it('a few lines at night take two taps, and need no title', async () => {
  const { origin, arjun, told } = played()
  await arjun.open(`${origin}/me/timeline`)
  await arjun.taps('post.open-only-me')
  await arjun.types('post.words', 'It rained all day, and nobody minded')
  await arjun.taps('post.send')
  await arjun.sees('post.done')
  await arjun.taps('post.back')
  await expect.poll(() => arjun.tab.run('document.body.innerText'), SOON).toContain('nobody minded')
  await told('Arjun', 'finds the few lines')
}, 60_000)

it('a day still to come stays in sight until it is put right', async () => {
  const { origin, arjun, told } = played()
  const words = () => arjun.tab.run('document.body.innerText')
  const isOff = () => arjun.tab.run(`document.querySelector('[data-step="post.send"]').disabled`)
  const writesYear = async (year: string) => {
    await arjun.taps('post.year')
    await arjun.tab.run(`document.querySelector('[data-step="post.year"]').select()`)
    await arjun.tab.ask('Input.insertText', { text: year })
  }
  await arjun.open(`${origin}/post?only=me`)
  await arjun.types('post.words', 'The first rain')
  await arjun.taps('post.happened')
  await writesYear('2062')
  await expect.poll(isOff, SOON).toBe(true)
  await arjun.taps('post.happened')
  expect(await words()).toContain('That is still to come. Please look at the date once more.')
  await told('Arjun', 'still reads why it can’t be kept')
  await writesYear('1962')
  await expect.poll(isOff, SOON).toBe(false)
  expect(await arjun.isThere('post.year')).toBe(true)
  await arjun.taps('post.happened')
  expect(await arjun.isThere('post.year')).toBe(false)
}, 60_000)
