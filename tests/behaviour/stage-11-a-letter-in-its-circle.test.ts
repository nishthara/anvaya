import type { Circle } from '@anvaya/shared'
import { beforeEach, expect, it } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { NOTHING, waitIsOver } from '../support/calm'
import { invitationFor, invite, leaveCircle, relativeIn, removeMember, setRole, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { circlesOf } from '../support/circles-at-home'
import { openView, seeShelf, seeStories, shelves, withAChild } from '../support/children'
import { accepts } from '../support/invitations'
import {
  circleTimelineOf,
  letterWorld,
  seeLetter,
  sendLetter,
  timelineOf,
  twoWriters,
  writeTo,
  writeToAll,
} from '../support/letters'
import type { LetterWorld } from '../support/letters'
import { must } from '../support/people'
import { block } from '../support/safety'
import { markSeen } from '../support/seen'
import { seeCircleTimeline, writes } from '../support/timelines'

let world: LetterWorld
let arjun: Someone
let meera: Someone
let kavya: Someone
let family: Circle
beforeEach(async () => {
  world = await letterWorld('2027-01-10T06:00:00Z')
  ;({ arjun, meera, circle: family } = await twoWriters(world))
  kavya = await relativeIn(world, family, 'Kavya')
})

const idsIn = async (call: Call, circle: Circle = family) =>
  (await circleTimelineOf(call, circle)).items.map(({ id }) => id)
const atHome = async (call: Call, { id }: Circle = family) => {
  const found = (await circlesOf(call)).find((one) => one.id === id)
  return found && { lastArrivedAt: found.lastArrivedAt, hasNew: found.hasNew }
}

it('11.20 A letter to one person stands in the circle it was sent in, for its two only. Nobody else there sees it, a sign of it or a gap. Its card says only who it is from and that it is for one person.', async () => {
  const cousins = must(await startAlone(arjun.call, 'Cousins'))
  const { id } = must(await writeTo(arjun.call, family, meera, 'Only for you'))
  expect([await idsIn(arjun.call), await idsIn(meera.call), await idsIn(kavya.call)]).toEqual([[id], [id], []])
  expect(await idsIn(arjun.call, cousins)).toEqual([])
  for (const one of [arjun, meera]) {
    const [entry] = (await circleTimelineOf(one.call, family)).items
    expect(entry).toMatchObject({ kind: 'letter', circles: [{ id: family.id }], isNew: one === meera, private: false })
    expect(entry?.letter?.to?.personId).toBe(meera.id)
  }
})

it('the circle lights up only for its reader, until they have opened it', async () => {
  const before = await atHome(kavya.call)
  const { id } = must(await writeTo(arjun.call, family, meera, 'Only for you'))
  const at = (await circleTimelineOf(meera.call, family)).items[0]?.arrivedAt
  expect(await atHome(meera.call)).toEqual({ lastArrivedAt: at, hasNew: true })
  expect(await atHome(arjun.call)).toMatchObject({ hasNew: false })
  expect(await atHome(kavya.call)).toEqual(before)
  must(await markSeen(meera.call, 'letter', id))
  expect(await atHome(meera.call)).toEqual({ lastArrivedAt: at, hasNew: false })
})

it('while it is on its way, its reader has no sign of it on the timeline, and its sender has it there', async () => {
  const { id } = must(await writeTo(arjun.call, family, meera, 'Slowly', 'post'))
  expect([await idsIn(arjun.call), await idsIn(meera.call)]).toEqual([[id], []])
  expect(await atHome(meera.call)).toEqual({ lastArrivedAt: null, hasNew: false })
  world.clock.pass({ days: 7 })
  await world.settle()
  expect([await idsIn(meera.call), await idsIn(kavya.call)]).toEqual([[id], []])
  expect((await atHome(meera.call))?.hasNew).toBe(true)
})

it('nobody else can tell from the pages that something is missing', async () => {
  const seen: string[] = []
  for (let n = 0; n < 3; n += 1) {
    seen.unshift(await writes(arjun.call, `Day ${String(n)}`, [family]))
    must(await writeTo(arjun.call, family, meera, `Only you, ${String(n)}`))
    must(await writeTo(meera.call, family, arjun, `And you, ${String(n)}`))
  }
  const found: string[] = []
  let before: string | undefined
  for (const isLast of [false, false, true]) {
    const page = must(await seeCircleTimeline(kavya.call, family, { limit: 1, ...(before && { before }) }))
    expect(page.items).toHaveLength(1)
    expect(page.next === null).toBe(isLast)
    found.push(...page.items.map(({ id }) => id))
    before = page.next ?? undefined
  }
  expect(found).toEqual(seen)
  expect(await idsIn(meera.call)).toHaveLength(9)
})

it('somebody who joins later, or was taken out, sees nothing of it, and an open screen isn’t told', async () => {
  const since = must(await kavya.call('seeChanges', {})).next
  const { id } = must(await writeTo(arjun.call, family, meera, 'Only for you'))
  await world.settle()
  expect(must(await kavya.call('seeChanges', { since }))).toMatchObject(NOTHING)
  const ravi = await relativeIn(world, family, 'Ravi')
  expect(await idsIn(ravi.call)).toEqual([])
  expect(await atHome(ravi.call)).toEqual({ lastArrivedAt: null, hasNew: false })

  must(await removeMember(arjun.call, family, meera.id))
  expect(await seeCircleTimeline(meera.call, family)).toEqual({ ok: false, error: 'not_found' })
  // Both keep it. It names no circle for whoever isn't there any more.
  expect(must(await seeLetter(meera.call, id)).text).toBe('Only for you')
  expect((await timelineOf(meera.call)).items).toMatchObject([{ id, circles: [] }])
  expect(await idsIn(arjun.call)).toEqual([id])
  expect([await idsIn(kavya.call), await idsIn(ravi.call)]).toEqual([[], []])

  must(await invite(arjun.call, family, 'Meera'))
  must(await accepts(meera.call, await invitationFor(world, 'Meera')))
  expect(await idsIn(meera.call)).toEqual([id])
})

it('it goes from their side when they remove it or block its writer, and stays with the other', async () => {
  const { id } = must(await writeTo(arjun.call, family, meera, 'Only for you'))
  must(await block(meera.call, arjun))
  expect([await idsIn(meera.call), (await atHome(meera.call))?.hasNew]).toEqual([[], false])
  expect(await idsIn(arjun.call)).toEqual([id])
})

it('one letter for all and one for one stand side by side, the newest first', async () => {
  const all = must(await writeToAll(arjun.call, family, 'For all')).id
  world.clock.pass({ minutes: 1 })
  const one = must(await writeTo(arjun.call, family, meera, 'Only for you')).id
  expect([await idsIn(meera.call), await idsIn(kavya.call)]).toEqual([[one, all], [all]])
})

it('when its sender leaves, its reader still finds it in the circle', async () => {
  must(await setRole(arjun.call, family, meera.id, 'core'))
  const { id } = must(await writeTo(arjun.call, family, meera, 'Only for you'))
  must(await leaveCircle(arjun.call, family))
  expect([await idsIn(meera.call), await idsIn(kavya.call)]).toEqual([[id], []])
})

it('one for a child never stands on its shelf, nor in the child’s own view', async () => {
  world = await letterWorld('2027-01-10T06:00:00Z')
  const { arjun: dad, meera: mum, circle, child, storyId } = await withAChild(world)
  await shelves(mum.call, child.id, storyId)
  const letter = { to: { personId: dad.id }, text: 'About the tooth', forChildId: child.id }
  const { id } = must(await sendLetter(mum.call, circle, letter))
  await waitIsOver(world)
  await world.settle()
  expect(await idsIn(dad.call, circle)).toContain(id)
  expect(must(await seeShelf(mum.call, child.id)).items).toMatchObject([{ turnId: storyId }])
  must(await openView(mum.call, child.id))
  expect(must(await seeStories(mum.call)).items).toMatchObject([{ turnId: storyId }])
  expect(await seeCircleTimeline(mum.call, circle)).toMatchObject({ ok: false })
})
