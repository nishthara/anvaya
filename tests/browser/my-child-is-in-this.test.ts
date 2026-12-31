import { beforeAll, describe, expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { startAlone } from '../support/circles'
import { accepts } from '../support/invitations'
import { createMemory } from '../support/memories'
import { must } from '../support/people'
import { allowChild, BUJJI } from '../support/parents'
import { askAdmins, askForItBack, letItBack, onlyDown } from '../support/taken-down'
import { writes } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters, signsInWith } from './support/family'
import { holdsLiveLine } from './support/live-line'
import { playsWithTwoPhones } from './support/two-phones'

const LAKSHMI = { name: 'Lakshmi', email: 'lakshmi@example.com', password: 'jasmine-1996', language: 'en-IN' } as const
const played = playsWithTwoPhones('my-child', { admin: LAKSHMI })
let family: Awaited<ReturnType<typeof arjunAndPaati>>
let childId = ''
beforeAll(async () => {
  family = await arjunAndPaati(played())
  const { id: personId } = must(await family.paati('seeProfile', {}))
  must(await family.call('changeMember', { circleId: family.circle.id, personId, role: 'core' }))
  const child = { circleId: family.circle.id, ...BUJJI } as never
  childId = must<{ id: string }>(await family.paati('createChild', child)).id
  must(await allowChild(family.paati, childId, family.circle))
}, 90_000)

it('Paati takes out what a child is in, Arjun asks, and only a yes lets it back', async () => {
  const { origin, arjun, other: paati, told } = played()
  const { call, circle } = family
  const id = await writes(call, 'Which bus she takes to school', [circle])
  await paati.open(`${origin}/circles/${circle.id}`)
  await paati.taps('circle.card')
  await paati.sees('taking.child')
  // Paati runs the circle too, and may have another reason.
  expect([await paati.isThere('taking.runs'), await paati.isThere('report.open')]).toEqual([true, true])
  await told('Kamala', 'finds both ways beside it')
  await paati.taps('taking.child')
  expect(await paati.says('taking.sure')).toContain('Not who or why, and nothing about a child')
  await told('Kamala', 'is told what it does')
  await fitsLargeLetters(paati)
  await paati.taps('taking.yes')
  await paati.sees('taking.done')
  await told('Kamala', 'has taken it out')

  await arjun.open(`${origin}/posts/${id}`)
  const said = await arjun.says('out.line')
  expect(said).toContain('Somebody here would rather not have this in the circle.')
  expect(said).toContain('You can share it there once they have said yes.')
  expect(said).not.toMatch(/child|parent|Paati|Kamala/iu)
  await told('Arjun', 'reads that it is out')
  await fitsLargeLetters(arjun)
  expect(await arjun.says('out.before')).toMatch(
    /^Whoever took it out may then see what they took out once more, and nothing else/u,
  )
  await arjun.taps('out.ask')
  await arjun.sees('out.asked')
  expect(await arjun.isThere('out.ask')).toBe(false)
  await arjun.taps('out.ask-admins')
  await arjun.sees('out.yes-ask-admins')
  await told('Arjun', 'is told what an admin sees')
  await paati.open(`${origin}/me`)
  await paati.taps('taken.open')
  await paati.sees('taken.asked')
  await told('Kamala', 'sees that somebody asks')
  await fitsLargeLetters(paati)
  const before = await paati.says('taken.thing')
  await paati.taps('taken.look')
  await paati.sees('taken.opened')
  expect([before, await paati.says('taken.thing')].map((one) => one.includes('Which bus'))).toEqual([false, true])
  await paati.taps('taken.allow')
  // It stays where it was until the list is opened again, so nothing else comes under the finger.
  const isOver = `document.querySelector('[data-step="taken.allow"]')?.disabled && document.querySelectorAll('[data-step="taken.asked"]').length`
  await expect.poll(() => paati.tab.run(isOver), { timeout: 10_000 }).toBe(1)
  await expect.poll(async () => (await onlyDown(call, { kind: 'post', id })).mayReturn, { timeout: 10_000 }).toBe(true)
  await paati.open(`${origin}/me/taken-out`)
  await expect.poll(() => paati.tab.run('document.body.innerText'), { timeout: 10_000 }).toContain('nothing out')
  await arjun.open(`${origin}/posts/${id}`)
  await arjun.sees('out.may-return')
}, 120_000)

it('Paati takes out a post and a memory because she runs the circle, and says nothing of the child', async () => {
  const { origin, other: paati, told } = played()
  const { call, paati: paatis, circle } = family
  const post = await writes(call, 'A joke that nobody liked', [circle])
  const memory = must(await createMemory(call, { circleIds: [circle.id], title: 'An old quarrel' }))
  const other = await writes(call, 'She rides her bicycle', [circle])
  const where = (step: string) =>
    paati.tab.run(`Math.round(document.querySelector('[data-step="${step}"]').getBoundingClientRect().top + scrollY)`)
  for (const [kind, id] of [
    ['post', post],
    ['memory', memory.id],
  ] as const) {
    await paati.open(`${origin}/${kind === 'post' ? 'posts' : 'memories'}/${id}?in=${circle.id}`)
    await paati.sees('taking.child')
    const before = [await where('taking.child'), await where('taking.runs')]
    // Each has its own words, and going back moves nothing.
    await paati.taps('taking.child')
    const forChild = await paati.says('taking.sure')
    await paati.taps('taking.no')
    expect([await where('taking.child'), await where('taking.runs')]).toEqual(before)
    await paati.taps('taking.runs')
    expect(await paati.says('taking.sure')).not.toBe(forChild)
    await told('Kamala', `takes out a ${kind} because she runs the circle`)
    await fitsLargeLetters(paati)
    await paati.taps('taking.yes')
    await paati.sees('taking.done')
    expect((await onlyDown(call, { kind, id })).mayReturn).toBe(false)
  }
  // The other reason still goes its own way, in the same circle, and what went wrong with one isn't said of the other.
  await paati.open(`${origin}/posts/${other}?in=${circle.id}`)
  await paati.taps('taking.runs')
  await paati.tab.ask('Network.enable')
  await paati.tab.ask('Network.setBlockedURLs', { urls: ['*/posts/*'] })
  await paati.taps('taking.yes')
  const wrong = `document.querySelector('[data-step="taking.sure"] [role="alert"]').innerText`
  await expect.poll(() => paati.tab.run(wrong)).not.toBe('')
  await paati.tab.ask('Network.setBlockedURLs', { urls: [] })
  await paati.taps('taking.no')
  await paati.taps('taking.child')
  expect(await paati.tab.run(wrong)).toBe('')
  await paati.taps('taking.yes')
  await paati.sees('taking.done')
  const asked = { circleId: circle.id, what: { kind: 'post', id: other } }
  // Only what was taken down for a child says "done" once more. What was taken out as whoever runs it isn't there.
  must(await paatis('takeDown', asked as never))
  expect(await paatis('takeDown', { ...asked, what: { kind: 'post', id: post } } as never)).toMatchObject({
    ok: false,
    error: 'not_found',
  })
}, 120_000)

it('offers nothing on one’s own, and asks an admin only after a yes', async () => {
  const { origin, arjun, other: paati } = played()
  const { call, paati: paatis, circle } = family
  const id = await writes(call, 'The rain came early', [circle])
  await arjun.open(`${origin}/posts/${id}?in=${circle.id}`)
  await arjun.sees('thing.words')
  expect(await arjun.isThere('taking.runs')).toBe(false)
  must(await paatis('takeDown', { circleId: circle.id, what: { kind: 'post', id } } as never))
  must(await askForItBack(call, (await onlyDown(call, { kind: 'post', id })).id))
  await arjun.open(`${origin}/posts/${id}`)
  await arjun.taps('out.ask-admins')
  await arjun.taps('out.yes-ask-admins')
  expect(await arjun.says('out.admins')).toBe('Somebody will look at it.')
  await paati.open(`${origin}/posts/${id}?in=${circle.id}`)
  await expect
    .poll(() => paati.tab.run('document.body.innerText.includes("isn\'t open to you")'), { timeout: 10_000 })
    .toBe(true)
}, 120_000)

it('with two circles Paati chooses one, and the other keeps it', async () => {
  const { origin, other: paati, told } = played()
  const { call, paati: paatis, circle } = family
  const cousins = must(await startAlone(paatis, 'Cousins'))
  const who = { kind: 'new', name: 'Arjun', callName: 'Arjun', language: 'en-IN' }
  const { linkUrl } = must(await paatis('invite', { circleId: cousins.id, who } as never))
  must(await accepts(call, linkTokenIn(linkUrl ?? '')))
  must(await allowChild(paatis, childId, cousins))
  const id = await writes(call, 'She learned to swim', [circle, cousins])
  await paati.open(`${origin}/new`)
  await paati.taps('home.new-post')
  await paati.taps('taking.child')
  await paati.sees('taking.circle')
  // Nothing goes before they have said from where.
  expect(await paati.isThere('taking.yes')).toBe(false)
  await told('Kamala', 'chooses from which circle')
  await fitsLargeLetters(paati)
  await paati.taps('taking.circle')
  const chosen = await paati.tab.run(
    `document.querySelector('[data-step="taking.circle"][aria-pressed="true"]').textContent`,
  )
  expect(await paati.says('taking.sure')).toContain(`Take it out of ${String(chosen)}?`)
  await paati.taps('taking.yes')
  await paati.sees('taking.done')
  const line = await onlyDown(call, { kind: 'post', id })
  expect(line.circleId).toBe(chosen === 'Cousins' ? cousins.id : circle.id)
  must(await paatis('seePost', { postId: id }))
}, 120_000)

it('whoever’s sign-in ran out finds it there right after they signed in again', async () => {
  const { origin, arjun } = played()
  const { paati: paatis, circle } = family
  const id = await writes(paatis, 'She lost a tooth', [circle])
  await arjun.open(`${origin}/me`)
  await arjun.sees('taken.open')
  await arjun.tab.ask('Network.clearBrowserCookies')
  // Inside the app, because with the page loaded anew, or with somebody else signing in, everything begins anew anyway.
  const address = JSON.stringify(`/posts/${id}?in=${circle.id}`)
  await arjun.tab.run(`history.pushState(null, '', ${address}); dispatchEvent(new PopStateEvent('popstate'))`)
  await arjun.types('sign-in.email', 'arjun@example.com')
  await arjun.types('sign-in.password', 'murukku-1996')
  await arjun.taps('sign-in.go')
  await arjun.sees('taking.runs')
}, 120_000)

describe('what Paati let back on another phone stays where it was until the list is opened again', () => {
  const buttons = `[...document.querySelectorAll('[data-step="taken.allow"]')]`
  const first = `${buttons}[0].getBoundingClientRect()`

  /** Two are out, and Paati looks at the list. The upper one is let back on another phone of theirs. */
  async function looksAtTwo(whose: string) {
    const { origin, other: paati } = played()
    const { call, paati: paatis, circle } = family
    const takesOut = async (words: string) => {
      const id = await writes(call, words, [circle])
      // As whoever runs the circle, because that may be done as often as it is needed.
      must(await paatis('takeOutPost', { circleId: circle.id, postId: id }))
      return id
    }
    const below = await takesOut(`${whose} new shoes`)
    const above = await takesOut(`${whose} old shoes`)
    const line = await holdsLiveLine(paati.tab)
    await paati.open(`${origin}/me/taken-out`)
    await paati.sees('taken.allow')
    /** Where the first button is on the page, and how many there are. */
    const places = () => paati.tab.run(`[Math.round(${first}.top + scrollY), ${buttons}.length].join()`)
    const before = await places()
    must(await letItBack(paatis, (await onlyDown(call, { kind: 'post', id: above })).id))
    /** Nothing but the upper one is over, and all of it stands where it was. */
    const isAsBefore = async () => {
      expect(await places()).toBe(before)
      expect(await paati.tab.run(`${buttons}.map((one) => one.disabled).slice(0, 2).join()`)).toBe('true,false')
      expect((await onlyDown(call, { kind: 'post', id: below })).mayReturn).toBe(false)
    }
    return { origin, paati, line, takesOut, isAsBefore }
  }

  it('and whoever goes through it with a keyboard keeps their place when a new one comes in above', async () => {
    const { paati, line, takesOut } = await looksAtTwo('Ravi’s')
    // The lower one, which nobody has let back.
    await paati.tab.run(`window.mine = ${buttons}[1]; window.mine.focus()`)
    const isStillThere = () => paati.tab.run('document.activeElement === window.mine')
    expect(await isStillThere()).toBe(true)
    const many = Number(await paati.tab.run(`${buttons}.length`))
    await takesOut('Ravi’s umbrella')
    await line.letsGo('/api/v1/me/removals')
    await expect.poll(() => paati.tab.run(`${buttons}.length`), { timeout: 10_000 }).toBe(many + 1)
    expect(await isStillThere()).toBe(true)
    // Also once the list no longer rests.
    await expect
      .poll(() => paati.tab.run(`window.mine.ariaDisabled !== 'true' && !window.mine.disabled`), { timeout: 10_000 })
      .toBe(true)
    expect(await isStillThere()).toBe(true)
  }, 120_000)

  it('when they tap it before the page has looked again', async () => {
    const { origin, paati, line, isAsBefore } = await looksAtTwo('Kuttima’s')
    // The last one taken out stands first.
    await paati.taps('taken.allow')
    await paati.sees('taken.trouble')
    await isAsBefore()
    await line.letsGo('/api/v1/me/removals')
    await isAsBefore()
    await paati.open(`${origin}/me/taken-out`)
    await paati.sees('taken.allow')
    expect(await paati.tab.run(`${buttons}[0].disabled`)).toBe(false)
  }, 120_000)

  it('when the page has looked again just before they tap', async () => {
    const { paati, line, isAsBefore } = await looksAtTwo('Bujji’s')
    const [x, y] = String(
      await paati.tab.run(`[${first}.left + ${first}.width / 2, ${first}.top + ${first}.height / 2].join()`),
    )
      .split(',')
      .map(Number)
    await line.letsGo('/api/v1/me/removals')
    // Where it stood when they reached for it.
    const at = { x, y, button: 'left', clickCount: 1 }
    await paati.tab.ask('Input.dispatchMouseEvent', { type: 'mousePressed', ...at })
    await paati.tab.ask('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at })
    await isAsBefore()
  }, 120_000)
})

it('an admin reads what its author asks, without a word of who, and lets it back', async () => {
  const { origin, other, told } = played()
  const { call, paati: paatis, circle } = family
  const id = await writes(call, 'The first day of school', [circle])
  must(await paatis('takeDown', { circleId: circle.id, what: { kind: 'post', id } } as never))
  must(await askAdmins(call, (await onlyDown(call, { kind: 'post', id })).id))
  await other.tab.ask('Network.clearBrowserCookies')
  await signsInWith(other, origin, LAKSHMI.email, LAKSHMI.password)
  await other.open(`${origin}/admin`)
  await other.types('admin.password', LAKSHMI.password)
  await other.taps('admin.enter')
  // The last one first.
  await other.taps('admin.case')
  await other.sees('admin.look')
  const said = String(await other.tab.run('document.body.innerText'))
  expect(said).toContain('whoever shared it asks for it back. Nobody reported it')
  expect(said).not.toMatch(/first day|Arjun|Paati|What the check said/u)
  expect(await other.isThere('admin.close-account')).toBe(false)
  await told('Kamala', 'opens what its author asks about')
  await fitsLargeLetters(other)
  await other.taps('admin.look')
  expect(await other.says('admin.evidence')).toContain('The first day of school')
  await other.taps('admin.open')
  await other.sees('admin.done')
  expect((await onlyDown(call, { kind: 'post', id })).mayReturn).toBe(true)
}, 120_000)
