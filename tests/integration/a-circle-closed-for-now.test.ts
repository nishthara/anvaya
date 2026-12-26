import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  invitationFor,
  invite,
  leaveCircle,
  newPerson,
  PASSWORD,
  removeMember,
  send,
  startAlone,
} from '../support/circles'
import type { Someone } from '../support/circles'
import {
  bringBack,
  closeAccount,
  closeCircle,
  closePlainly,
  goesForGood,
  seeClosedCircles,
  seeClosure,
} from '../support/closing'
import { drops, watches } from '../support/calm'
import { asks, says } from '../support/gatherings'
import { atHome } from '../support/home'
import { daysPass, everything } from '../support/housekeeping'
import { accepts, seesInvitation } from '../support/invitations'
import { seeEnvelopes, seeLetter, sendLetter, writeTo, writeToAll } from '../support/letters'
import { allowChild, bothParents, childrenIn, circlesOf, seeParents, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { lends, seeVoice } from '../support/readings'
import { changePost, seePost, seesIn, unsharePost, writes } from '../support/timelines'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })
const HIDDEN = { ok: false, error: 'not_found' }
const NOT_EMPTY = { ok: false, error: 'circle_not_empty' }
const DAY = 24 * 60 * 60 * 1000

let family: TwoCircles
beforeEach(async () => {
  family = await twoCircles()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const closes = ({ call }: Someone = family.arjun, circle = family.circle) =>
  closeCircle(call, circle, circle.name, { password: PASSWORD })
const seesIt = async ({ call }: Someone) => (await call('seeCircle', { circleId: family.circle.id })).ok
const namesOf = async (call: Someone['call']) => must(await seeClosedCircles(call)).items.map(({ name }) => name)

describe('a closed circle', () => {
  it('is gone for everybody at once, also from open screens, and nothing of it is deleted', async () => {
    const { world, arjun, meera, appa, circle } = family
    const id = await writes(meera.call, 'The old house', [circle])
    await world.settle()
    const heard = await watches(appa.call)
    must(await closes())
    expect(drops(await heard(), id)).toBe(true)
    for (const one of [arjun, meera, appa]) {
      expect(await seesIt(one)).toBe(false)
      expect(must(await atHome(one.call)).circles.map(({ id: seen }) => seen)).not.toContain(circle.id)
    }
    expect(await seePost(appa.call, id)).toEqual(HIDDEN)
    expect(must(await seePost(meera.call, id)).text).toBe('The old house')
    expect((await everything(world)).post_circle).toHaveLength(1)
  })

  it('can be brought back by whoever ran it, and by nobody else', async () => {
    const { meera, appa, arjun, circle, suresh } = family
    must(await closes())
    const { items } = must(await seeClosedCircles(meera.call))
    expect(items).toEqual([{ id: circle.id, name: circle.name, goneForGoodAt: expect.any(String) as string }])
    const days = (Date.parse(items[0]?.goneForGoodAt ?? '') - Date.now()) / DAY
    expect(Math.abs(days - 30)).toBeLessThan(0.01)
    for (const one of [appa, suresh]) {
      expect(await namesOf(one.call)).toEqual([])
      expect(await bringBack(one.call, circle)).toEqual(HIDDEN)
    }
    must(await bringBack(meera.call, circle))
    for (const one of [arjun, meera, appa]) expect(await seesIt(one)).toBe(true)
    for (const one of [arjun, meera]) expect(await namesOf(one.call)).toEqual([])
    expect(await bringBack(arjun.call, circle)).toEqual(HIDDEN)
  })

  it('comes back with those who were in it, but not with those who had left', async () => {
    const { world, meera, appa, arjun, circle } = family
    must(await leaveCircle(appa.call, circle))
    must(await closes())
    must(await bringBack(meera.call, circle))
    expect(await seesIt(appa)).toBe(false)
    must(await removeMember(meera.call, circle, arjun.id as never))
    must(await closes(meera))
    expect(await bringBack(arjun.call, circle)).toEqual(HIDDEN)
    expect(world.problems).toEqual([])
  })

  it('comes back with its posts and stories, and the letters to everybody', async () => {
    const { world, arjun, meera, appa, circle } = family
    await writes(meera.call, 'The old house', [circle])
    const { thread } = must(await asks(arjun.call, circle, appa, 'Who sang?'))
    await says(appa.call, thread.id, 'Paati sang.')
    const all = must(await writeToAll(arjun.call, circle, 'To all of you'))
    await world.settle()
    must(await closes())
    expect(await seeLetter(meera.call, all.id)).toEqual(HIDDEN)
    expect(await send(appa.call, 'seeThread', { threadId: thread.id })).toEqual(HIDDEN)
    must(await bringBack(arjun.call, circle))
    expect(await seesIn(appa.call, circle)).toContain('The old house')
    expect(must(await seeLetter(meera.call, all.id)).text).toBe('To all of you')
    expect(JSON.stringify(must(await send(appa.call, 'seeThread', { threadId: thread.id })))).toContain('Paati sang.')
  })

  it('goes for good after its days, with everything in it, and not before', async () => {
    const { world, meera, circle } = family
    const mine = await writes(meera.call, 'The old house', [circle])
    must(await writeToAll(meera.call, circle, 'To all of you'))
    must(await closes())
    await world.cleanUp()
    expect(await namesOf(meera.call)).toEqual([circle.name])
    await goesForGood(world)
    expect(await namesOf(meera.call)).toEqual([])
    expect(await bringBack(meera.call, circle)).toEqual(HIDDEN)
    const left = JSON.stringify(await everything(world))
    for (const gone of [circle.id, circle.name, 'To all of you']) expect(left).not.toContain(gone)
    expect(must(await seePost(meera.call, mine)).text).toBe('The old house')
  })

  it('keeps its days also where circles nobody opens go sooner', async () => {
    const { world, meera, circle } = family
    world.change({ keep: { quietCircles: 1 } })
    must(await closes())
    await daysPass(world, 20)
    await world.cleanUp()
    must(await meera.call('signIn', { email: 'meera@example.com', password: PASSWORD }))
    must(await bringBack(meera.call, circle))
  })

  it('leaves its name free, and doesn’t count among those that somebody is in', async () => {
    const { world, meera, circle } = family
    world.change({ circlesPerPersonMax: 2 })
    expect(await startAlone(meera.call, 'A third')).toEqual({ ok: false, error: 'too_many_circles' })
    must(await closes(meera))
    must(await startAlone(meera.call, circle.name))
    expect(await bringBack(meera.call, circle)).toEqual({ ok: false, error: 'too_many_circles' })
    expect(await namesOf(meera.call)).toEqual([circle.name])
  })

  it('keeps an author from changing what is shared there, until they take it out', async () => {
    const { world, meera, arjun, appa, circle } = family
    const id = await writes(meera.call, 'The old house', [circle])
    must(await closes())
    expect(must(await seePost(meera.call, id)).circles).toEqual([circle.id])
    expect(await changePost(meera.call, id, { text: 'Only for me' })).toEqual({ ok: false, error: 'left_circle' })
    must(await unsharePost(meera.call, id, circle))
    must(await changePost(meera.call, id, { text: 'Only for me' }))
    must(await bringBack(arjun.call, circle))
    await world.settle()
    expect(await seePost(appa.call, id)).toEqual(HIDDEN)
  })
})

describe('what it needs', () => {
  it('is a plain yes while nobody has put anything in it, whoever is there', async () => {
    const { arjun, circle } = family
    expect(must(await seeClosure(arjun.call, circle))).toEqual({ needs: 'yes', keptForDays: 30 })
    must(await closePlainly(arjun.call, circle))
    expect(await seesIt(arjun)).toBe(false)
  })

  it.each([
    ['a post', () => writes(family.meera.call, 'Hello', [family.circle])],
    ['a question', async () => must(await asks(family.arjun.call, family.circle, family.appa, 'Who sang?'))],
    ['a letter to all', async () => must(await writeToAll(family.meera.call, family.circle, 'To all'))],
    ['their own letter', async () => must(await writeTo(family.arjun.call, family.circle, family.appa, 'To you'))],
  ])('is the name and a proof with %s in it', async (_what, make) => {
    const { world, arjun, circle } = family
    await make()
    await world.settle()
    expect(must(await seeClosure(arjun.call, circle)).needs).toBe('name_and_proof')
    expect(await closePlainly(arjun.call, circle)).toEqual(NOT_EMPTY)
    expect(await seesIt(arjun)).toBe(true)
    for (const half of [{ name: circle.name }, { proof: { password: PASSWORD } }]) {
      const tried = await send(arjun.call, 'closeCircle', { circleId: circle.id, ...half })
      expect(tried).toEqual({ ok: false, error: 'invalid_request' })
    }
    must(await closes())
  })

  it('answers the same with and without a letter between two others, and that letter comes back too', async () => {
    const { world, arjun, meera, appa, circle } = family
    const without = must(await seeClosure(arjun.call, circle))
    const { id } = must(await writeTo(meera.call, circle, appa, 'Only between us'))
    await world.settle()
    expect(must(await seeClosure(arjun.call, circle))).toEqual(without)
    expect(must(await seeClosure(meera.call, circle)).needs).toBe('name_and_proof')

    const empty = must(await startAlone(arjun.call, 'Neighbours'))
    const answers = [await closePlainly(arjun.call, empty), await closePlainly(arjun.call, circle)]
    expect(answers[0]).toMatchObject({ ok: true })
    expect(answers[1]).toEqual(answers[0])
    const days = must(await seeClosedCircles(arjun.call)).items.map(({ goneForGoodAt }) => goneForGoodAt?.slice(0, 10))
    expect(days[1]).toBe(days[0])
    must(await bringBack(arjun.call, circle))
    expect(must(await seeLetter(appa.call, id)).text).toBe('Only between us')
  })

  it('is only for those who run it to know', async () => {
    const { appa, suresh, circle } = family
    for (const { call } of [appa, suresh]) {
      expect(await seeClosure(call, circle)).toEqual(HIDDEN)
      expect(await closePlainly(call, circle)).toEqual(HIDDEN)
    }
  })
})

describe('what ends for good', () => {
  it('invitations', async () => {
    const { world, arjun, circle } = family
    must(await invite(arjun.call, circle, 'Diya'))
    const token = await invitationFor(world, 'Diya')
    const diya = await newPerson(world, 'Diya')
    must(await closes())
    must(await bringBack(arjun.call, circle))
    expect((await seesInvitation(world.browser(), token)).ok).toBe(false)
    expect((await accepts(diya.call, token)).ok).toBe(false)
  })

  it('letters on their way, which their senders keep', async () => {
    const { world, arjun, meera, appa, circle } = family
    const at = new Date(Date.now() + DAY).toISOString()
    const { id } = must(
      await sendLetter(meera.call, circle, { to: { personId: appa.id }, text: 'For tomorrow', sendAs: { at } }),
    )
    expect(must(await seeEnvelopes(appa.call)).items).toHaveLength(1)
    must(await closes())
    must(await bringBack(arjun.call, circle))
    world.minutesLater(3 * 24 * 60)
    await world.tick()
    expect(must(await seeEnvelopes(appa.call)).items).toEqual([])
    expect(await seeLetter(appa.call, id)).toEqual(HIDDEN)
    expect(must(await seeLetter(meera.call, id)).text).toBe('For tomorrow')
  })

  it('a lent voice', async () => {
    const { world, arjun, meera, circle } = family
    await lends(world, meera.call, [circle])
    must(await closes())
    must(await bringBack(arjun.call, circle))
    expect(must(await seeVoice(meera.call)).voice).toBeNull()
  })

  it('every yes to a child, with what was shared for them', async () => {
    const { world, arjun, meera, appa, circle, child } = family
    await bothParents(family, [circle])
    const hers = await writes(meera.call, 'Her first tooth', [circle], { forChildId: child.id })
    await world.settle()
    must(await closes())
    must(await bringBack(meera.call, circle))
    await world.settle()
    expect(must(await childrenIn(appa.call, circle)).items).toEqual([])
    expect(await seePost(appa.call, hers)).toEqual(HIDDEN)
    must(await allowChild(meera.call, child.id, circle))
    expect(must(await childrenIn(appa.call, circle)).items).toEqual([])
    must(await allowChild(arjun.call, child.id, circle))
    expect(must(await childrenIn(appa.call, circle)).items).toHaveLength(1)
    expect(await seePost(appa.call, hers)).toEqual(HIDDEN)
  })
})

describe('meanwhile', () => {
  it('a child stays with both parents when the circle goes that the profile was made in, if it is in use elsewhere', async () => {
    const { world, arjun, meera, circle, cousins, child } = family
    await bothParents(family, [circle, cousins])
    must(await closes())
    await goesForGood(world)
    for (const { call } of [arjun, meera]) expect(must(await seeParents(call, child.id)).items).toHaveLength(2)
    expect(must(await circlesOf(meera.call, child.id)).items).toMatchObject([{ circleId: cousins.id, isAllowed: true }])
  })

  it('somebody closes their account, and isn’t there when it comes back', async () => {
    const { arjun, meera, circle } = family
    must(await closes())
    must(await closeAccount(arjun.call, { password: PASSWORD }))
    must(await bringBack(meera.call, circle))
    const { members } = must(await meera.call('seeCircle', { circleId: circle.id }))
    expect(members.map(({ name }) => name)).not.toContain('Arjun')
  })

  it('the last one with an account closes it, and the circle goes at once', async () => {
    const { world } = family
    const kamala = await newPerson(world, 'Kamala')
    const alone = must(await startAlone(kamala.call, 'Only for Kamala'))
    must(
      await kamala.call('addMember', { circleId: alone.id, name: 'Lakshmi', callName: 'Lakshmi', language: 'ta-IN' }),
    )
    must(await closes(kamala, alone))
    must(await closeAccount(kamala.call, { password: PASSWORD }))
    await world.settle()
    expect(JSON.stringify(await everything(world))).not.toMatch(/Kamala|Lakshmi/)
  })

  it('somebody without an account keeps their place while another circle goes', async () => {
    const { world, arjun, circle, meera, cousins } = family
    must(
      await arjun.call('addMember', { circleId: circle.id, name: 'Lakshmi', callName: 'Lakshmi', language: 'ta-IN' }),
    )
    must(await closes())
    must(await closes(meera, cousins))
    await world.db.query(`update circle set closed_at = closed_at - interval '31 days' where id = $1`, [cousins.id])
    await world.cleanUp()
    must(await bringBack(arjun.call, circle))
    const { members } = must(await arjun.call('seeCircle', { circleId: circle.id }))
    expect(members.map(({ name }) => name)).toContain('Lakshmi')
  })
})
