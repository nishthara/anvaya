import { expect, it, vi } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { setRole } from '../support/circles'
import { joins } from '../support/invitations'
import { allowChild, askParent, becomeParent } from '../support/parents'
import { must } from '../support/people'
import { createPost } from '../support/timelines'
import { signsInWith } from './support/family'
import { movesIn, watchesMoves } from './support/moves'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

// The other designs come once this one is locked.
vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-grey'
})

const played = playsWithTwoPhones('a-child-stays-put')
const SOON = { timeout: 30_000 }

it("nothing on a child's page moves when somebody else answers, comes, or gives a phone away", async () => {
  const play = played()
  const { origin, local, arjun, told } = play
  const { arjun: call, paati, circle, her } = await paatiAtHome(play)
  const child = must(await createChild(call, circle))
  must(await setRole(call, circle, her.id, 'core'))
  must(await allowChild(call, child.id, circle))
  must(await askParent(call, child.id, her))
  await signsInWith(arjun, origin, 'arjun@example.com', 'murukku-1996')
  const text = () => arjun.tab.run('document.body.innerText')
  /** From the top of the page to its end. */
  const steps = () =>
    arjun.tab.run(
      `[...document.querySelectorAll('[data-step]')].map((one) => one.dataset.step).filter((one) => /^child\\.(hand-over|phones|share|not-shown)$/.test(one))`,
    ) as Promise<string[]>

  await watchesMoves(arjun.tab)
  await arjun.open(`${origin}/children/${child.id}`)
  await arjun.sees('child.hand-over')
  await arjun.sees('parent.take-back')
  must(await becomeParent(paati, child.id))
  await expect.poll(text, SOON).toMatch(/waits for a yes from/u)
  await told('Arjun', 'reads that somebody looks after the child with him')
  expect(await movesIn(arjun.tab)).toEqual([])
  must(await allowChild(paati, child.id, circle))
  await expect.poll(text, SOON).not.toMatch(/waits for a yes from/u)
  expect(await movesIn(arjun.tab)).toEqual([])

  // His other phone.
  const handsOver = async () => {
    const other = local.browser()
    must(await other('signIn', { email: 'arjun@example.com', password: 'murukku-1996' }))
    must(await other('openChildView', { childId: child.id }))
  }
  await handsOver()
  await arjun.sees('child.phones')
  await told('Arjun', 'learns that his other phone is with the child')
  expect((await steps()).at(-1)).toBe('child.phones')

  // Whoever Paati invites is new to Arjun.
  const who = { kind: 'new' as const, name: 'Suresh', callName: 'Suresh', language: 'en-IN' as const }
  const { linkUrl } = must(await paati('invite', { circleId: circle.id, who }))
  const suresh = { email: 'suresh@example.com', password: 'jasmine-1971' }
  must(await joins(local.browser(), linkTokenIn(linkUrl ?? ''), suresh))
  // Only once something rings does an open page look again.
  must(await createPost(paati, { circleIds: [circle.id], text: 'Suresh is here' }))
  await arjun.sees('child.not-shown')
  expect((await steps()).slice(-2)).toEqual(['child.phones', 'child.not-shown'])
  await told('Arjun', 'learns who is new and does not see the child yet')
  await arjun.sees('child.let-see')
  // It ends elsewhere, and the yes below stays where it is.
  must(await call('endChildViews', { childId: child.id }))
  await expect.poll(() => arjun.isThere('child.phones'), SOON).toBe(false)
  await told('Arjun', 'has the other phone back')
  expect(await movesIn(arjun.tab)).toEqual([])

  // He ends it himself. A quick second tap must not land on that yes.
  await handsOver()
  await arjun.sees('child.end-view')
  const yes = () =>
    arjun.tab.run(`document.querySelector('[data-step="child.let-see"]').getBoundingClientRect().top + scrollY`)
  const before = await yes()
  await arjun.taps('child.end-view')
  await arjun.sees('child.view-ended')
  expect(await yes()).toBe(before)
}, 180_000)
