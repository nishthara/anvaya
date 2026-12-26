import { afterEach, beforeEach, expect, it } from 'vitest'
import { send } from '../support/circles'
import { seeThread } from '../support/conversations'
import { appaIn, ask, FAMILY, must } from '../support/people'
import {
  decide,
  dispute,
  heldPost,
  mark,
  NOT_FOUND,
  onlyCase,
  picturePost,
  postOf,
  report,
  safeFamily,
  seeCase,
  takeBackReport,
  twoAdmins,
} from '../support/safety'
import type { SafeFamily } from '../support/safety'
import type { Someone } from '../support/circles'
import { changePost, seePost } from '../support/timelines'

const DOUBT = mark('violence', 0.5)
const WAR = `Appa in the war ${DOUBT}`
const HELD = `${WAR} [[judge:hold]]`

let family: SafeFamily
let lakshmi: Someone
/** The first look has no second yet, unless a test turns it on. */
beforeEach(async () => {
  family = await safeFamily({ hasSecondLook: false })
  lakshmi = (await twoAdmins(family.world)).first
  await family.world.settle()
  family.world.safety.asked = []
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})

const passes = () => family.world.safety.asked.map(({ pass }) => pass)
const dearer = () => passes().filter((pass) => pass === 'judge' || pass === 'challenge')
const others = () => seePost(family.meera.call, id)
let id: string
async function sharesAndDisputes(text: string) {
  id = await heldPost(family, text)
  must(await dispute(family.arjun.call, postOf(id)))
  await family.world.settle()
}
async function secondLookBegins() {
  family.world.change({ hasSecondLook: true })
  await family.world.tick()
  await family.world.settle()
}
async function changesTo(...texts: string[]) {
  for (const text of texts) {
    must(await changePost(family.arjun.call, id, { text }))
    await family.world.settle()
  }
}

it('why the second look closed something is there for the admin once its author disputes that', async () => {
  family.world.change({ hasSecondLook: true })
  await sharesAndDisputes(HELD)
  expect(await onlyCase(lakshmi.call)).toMatchObject({ why: 'disputed', reasons: ['meant_to_harm'] })
  // Nobody is asked again for that.
  expect(dearer()).toEqual(['judge'])
})

it('after a dispute two times "fine" only gives an admin reasons, and opens nothing', async () => {
  await sharesAndDisputes(WAR)
  expect((await onlyCase(lakshmi.call)).reasons).toEqual([])
  await secondLookBegins()
  await family.world.tick()
  expect(dearer()).toEqual(['judge', 'challenge'])
  expect(await others()).toEqual(NOT_FOUND)
  expect(must(await seePost(family.arjun.call, id))).toMatchObject({ check: { status: 'disputed' } })
  const waiting = await onlyCase(lakshmi.call)
  expect(waiting).toMatchObject({ decision: 'waiting', reasons: ['family_life'] })
  must(await decide(lakshmi.call, waiting.id, 'open'))
  must(await others())
})

it('what is disputed doesn’t open by changing it and going back, but another text has a fresh start', async () => {
  await sharesAndDisputes(WAR)
  family.world.change({ hasSecondLook: true })
  await changesTo('The mangoes came')
  must(await others())
  await changesTo(WAR)
  expect(await others()).toEqual(NOT_FOUND)
  expect(must(await seePost(family.arjun.call, id))).toMatchObject({ check: { status: 'disputed' } })
  expect(await onlyCase(lakshmi.call)).toMatchObject({ decision: 'waiting' })
})

it.each(['open', 'closed'] as const)('no other model is asked where an admin has decided: %s', async (decision) => {
  await sharesAndDisputes(decision === 'open' ? HELD : WAR)
  must(await decide(lakshmi.call, (await onlyCase(lakshmi.call)).id, decision))
  await secondLookBegins()
  await changesTo('The mangoes came', decision === 'open' ? HELD : WAR)
  await family.world.tick()
  await family.world.tick()
  expect((await others()).ok).toBe(decision === 'open')
  expect(dearer()).toEqual([])
})

it.each(['open', 'closed'] as const)(
  'an admin who decides while the models still look has the last word: %s',
  async (decision) => {
    const { world } = family
    await sharesAndDisputes(decision === 'open' ? HELD : WAR)
    const { id: caseId } = await onlyCase(lakshmi.call)
    const { judge } = world.safety
    world.safety.judge = async (part, doubts) => {
      must(await decide(lakshmi.call, caseId, decision))
      return judge(part, doubts)
    }
    await secondLookBegins()
    expect(dearer()[0]).toBe('judge')
    expect((await others()).ok).toBe(decision === 'open')
    expect(must(await seeCase(lakshmi.call, caseId))).toMatchObject({ decision, reasons: [] })
  },
)

it('an intimate picture that somebody reported gets reasons too, stays closed, and its author pays nothing', async () => {
  const { world, arjun, meera, appa } = family
  world.change({ hasSecondLook: true })
  id = (await picturePost(family, 'the sea')).postId
  await world.settle()
  await world.db.query('delete from safety_spending')
  must(await report(meera.call, postOf(id), 'intimate'))
  await world.settle()
  await world.tick()
  expect(await onlyCase(lakshmi.call)).toMatchObject({ why: 'reported', reasons: ['family_life'] })
  expect(await seePost(appa.call, id)).toEqual(NOT_FOUND)
  const { rows } = await world.db.query<{ id: string }>('select person_id as id from safety_spending')
  const payers = rows.map((row) => row.id)
  expect(payers).toContain(meera.id)
  expect(payers).not.toContain(arjun.id)
})

it('nothing that somebody said is about a child goes to another model', async () => {
  const { world, meera } = family
  id = (await picturePost(family, 'the sea')).postId
  await world.settle()
  must(await report(meera.call, postOf(id), 'child_sexual'))
  await dispute(family.arjun.call, postOf(id))
  await secondLookBegins()
  expect(dearer()).toEqual([])
  expect(await onlyCase(lakshmi.call)).toMatchObject({ why: 'child' })
})

it('what the judge finds about a child in something disputed becomes a child case, and goes no further', async () => {
  const { world } = family
  await sharesAndDisputes(WAR)
  world.safety.answers.judge = { verdict: 'hold', about: 'child_sexual', reasons: ['cannot_tell'] }
  await secondLookBegins()
  expect(dearer()).toEqual(['judge'])
  expect(await onlyCase(lakshmi.call)).toMatchObject({ why: 'child', reasons: ['cannot_tell'], decision: 'waiting' })
  expect((await world.db.query('select 1 from child_case')).rows).toHaveLength(1)
  expect(await others()).toEqual(NOT_FOUND)
})

it('without an answer nothing changes, and a model that only talks nonsense isn’t paid for ever', async () => {
  const { world } = family
  await sharesAndDisputes(WAR)
  world.safety.answers.judge = 'fine'
  world.change({ hasSecondLook: true })
  for (let i = 0; i < 8; i++) {
    await world.db.query(`update admin_case set next_look_at = now() where next_look_at < 'infinity'`)
    await world.tick()
  }
  expect(dearer()).toHaveLength(5)
  expect(await onlyCase(lakshmi.call)).toMatchObject({ decision: 'waiting', reasons: [] })
  expect(await others()).toEqual(NOT_FOUND)
})

it('said to be about a child after an admin opened it, it closes, and no look opens it before an admin has looked again', async () => {
  // Whoever reported it doesn't see it any more.
  const { world, meera, arjun, appa } = family
  world.change({ hasSecondLook: true })
  await sharesAndDisputes(HELD)
  const { id: caseId } = await onlyCase(lakshmi.call)
  must(await decide(lakshmi.call, caseId, 'open'))
  await world.settle()
  world.safety.asked = []

  must(await report(meera.call, postOf(id), 'child_sexual'))
  expect(await seePost(appa.call, id)).toEqual(NOT_FOUND)
  await changesTo('The mangoes came', HELD)
  await world.tick()
  await world.tick()
  expect(await seePost(appa.call, id)).toEqual(NOT_FOUND)
  expect(dearer()).toEqual([])
  expect(must(await seePost(arjun.call, id))).toHaveProperty('check')
  expect(await onlyCase(lakshmi.call)).toMatchObject({ id: caseId, why: 'child', decision: 'waiting' })
  must(await decide(lakshmi.call, caseId, 'open'))
  must(await seePost(appa.call, id))
})

it('any other report leaves open what an admin opened, and asks no model', async () => {
  const { world, arjun, meera, appa } = family
  world.change({ hasSecondLook: true })
  await sharesAndDisputes(HELD)
  must(await decide(lakshmi.call, (await onlyCase(lakshmi.call)).id, 'open'))
  await world.settle()
  world.safety.asked = []
  for (const { call } of [meera, appa]) must(await report(call, postOf(id), 'intimate'))
  await world.settle()
  await world.tick()
  expect(must(await seePost(arjun.call, id))).not.toHaveProperty('check')
  expect(dearer()).toEqual([])
})

it('no report that is taken back opens what was disputed, was reported as something else, and came back', async () => {
  const { world, arjun, meera } = family
  await sharesAndDisputes(WAR)
  await changesTo('The mangoes came')
  const taken = must(await report(meera.call, postOf(id), 'intimate')).id
  await world.db.query(`update safety_check set status = 'reported' where post_id = $1`, [id])
  must(await dispute(arjun.call, postOf(id)))
  world.change({ hasSecondLook: true })
  await changesTo(WAR)
  must(await takeBackReport(meera.call, taken))
  await world.tick()
  await world.settle()
  expect(await others()).toEqual(NOT_FOUND)
  expect(must(await seePost(arjun.call, id))).toMatchObject({ check: { status: 'disputed' } })
})

it.each([
  ['opens', ''],
  ['keeps closed', ' [[judge:hold]]'],
])('of a question that an admin let through, it hears only the name beside it, and %s it', async (ends, hint) => {
  const { arjun } = family
  const circle = must(await arjun.call('startCircle', FAMILY))
  const question = { kind: 'text' as const, text: HELD }
  const asked = { circleId: circle.id, tellerId: appaIn(circle), question, withoutJoining: true }
  const { thread } = must(await ask(arjun.call, asked))
  await family.world.settle()
  const turn = async () => must(await seeThread(arjun.call, thread)).turns[0]
  must(await dispute(arjun.call, { kind: 'turn', id: (await turn())?.id ?? '' }))
  must(await decide(lakshmi.call, (await onlyCase(lakshmi.call)).id, 'open'))
  await family.world.settle()
  family.world.change({ hasSecondLook: true })
  family.world.safety.asked = []

  const callName = `Appa ${DOUBT}${hint}`
  must(await send(arjun.call, 'changeRelationship', { circleId: circle.id, personId: appaIn(circle), callName }))
  await family.world.tick()
  await family.world.settle()
  expect('check' in ((await turn()) ?? {})).toBe(ends !== 'opens')
  expect(dearer()[0]).toBe('judge')
  expect(JSON.stringify(family.world.safety.asked)).not.toContain('in the war')
})
