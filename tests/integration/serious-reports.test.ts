import { expect, it } from 'vitest'
import { must } from '../support/people'
import { calmFamily } from '../support/calm'
import { openView } from '../support/children'
import { relativeIn, seeProfile } from '../support/circles'
import { opensLine, rings } from '../support/live-line'
import {
  admin,
  askWho,
  casesOf,
  decide,
  found,
  holdBack,
  lookAt,
  NOT_FOUND,
  onlyCase,
  picturePost,
  postOf,
  report,
  safeFamily,
  seeCase,
  seeRecords,
  shutDown,
  takeBackReport,
  twoAdmins,
} from '../support/safety'
import type { SafeFamily } from '../support/safety'
import { changePost, deletePost, seePost, seesIn, writes } from '../support/timelines'

const KINDS = ['threats', 'self_harm', 'violence', 'fraud'] as const
const WORDS = 'You will be sorry'

async function family() {
  const all = await safeFamily()
  const { world, arjun, circle } = all
  return { ...all, id: await writes(arjun.call, WORDS, [circle]), lakshmi: await admin(world) }
}
const settle = async ({ world }: Pick<SafeFamily, 'world'>) => {
  await world.settle()
  await world.tick()
}

it.each(KINDS)('one report of %s tells the admins, and the others still see it', async (kind) => {
  const all = await family()
  const { arjun, meera, appa, circle, id, lakshmi } = all
  const before = must(await seePost(arjun.call, id))
  must(await report(meera.call, postOf(id), kind))
  await settle(all)
  expect(await seePost(meera.call, id)).toEqual(NOT_FOUND)
  expect(await seesIn(appa.call, circle)).toEqual([WORDS])
  expect(must(await seePost(arjun.call, id))).toEqual(before)
  const one = await onlyCase(lakshmi.call)
  expect(one).toMatchObject({ kind: 'post', why: 'reported', about: kind, decision: 'waiting', othersCanSee: true })
  expect(JSON.stringify(one)).not.toMatch(new RegExp(`${WORDS}|${meera.id}|${arjun.id}|${circle.id}`))
  expect(must(await lookAt(lakshmi.call, one.id))).toMatchObject({ words: WORDS, files: [] })
  expect(must(await seeRecords(lakshmi.call)).items[0]).toMatchObject({ did: 'looked', caseId: one.id })
  expect(await askWho(lakshmi.call, one.id)).toEqual(NOT_FOUND)
})

it.each(['sexual', 'other', 'intimate'] as const)('one report of words as %s still tells no admin', async (kind) => {
  const all = await family()
  must(await report(all.meera.call, postOf(all.id), kind))
  await settle(all)
  expect(await casesOf(all.lakshmi.call)).toEqual([])
  must(await seePost(all.appa.call, all.id))
})

it('two reports still close it, and then the admins read that the others can’t see it', async () => {
  const all = await family()
  const { arjun, meera, appa, id, lakshmi } = all
  must(await report(meera.call, postOf(id), 'threats'))
  must(await report(appa.call, postOf(id), 'other'))
  await settle(all)
  expect(await seePost(arjun.call, id)).toMatchObject({ data: { check: { status: 'held', about: null } } })
  expect(await onlyCase(lakshmi.call)).toMatchObject({ about: 'threats', othersCanSee: false })
})

it('left open, it stays so for those words, and nobody hears of them again', async () => {
  const all = await family()
  const { world, arjun, meera, appa, circle, id, lakshmi } = all
  const suresh = await relativeIn(world, circle, 'Suresh')
  must(await report(meera.call, postOf(id), 'threats'))
  const { id: caseId } = await onlyCase(lakshmi.call)
  must(await decide(lakshmi.call, caseId, 'open'))
  expect(await casesOf(lakshmi.call)).toEqual([])
  for (const { call } of [appa, suresh]) must(await report(call, postOf(id), 'violence'))
  await settle(all)
  expect(await casesOf(lakshmi.call)).toEqual([])
  expect(must(await seePost(arjun.call, id))).not.toHaveProperty('check')
  // Other words are something else.
  must(await changePost(arjun.call, id, { text: 'You will really be sorry' }))
  await settle(all)
  must(await report((await relativeIn(world, circle, 'Kavya')).call, postOf(id), 'threats'))
  expect(await onlyCase(lakshmi.call)).toMatchObject({ about: 'threats', othersCanSee: true })
})

it('closed for everybody, its author reads what they read after two reports', async () => {
  const all = await family()
  const { arjun, meera, appa, circle, id, lakshmi } = all
  must(await report(meera.call, postOf(id), 'threats'))
  must(await decide(lakshmi.call, (await onlyCase(lakshmi.call)).id, 'closed'))
  expect(await seePost(appa.call, id)).toEqual(NOT_FOUND)
  const other = await writes(arjun.call, 'Something else', [circle])
  for (const { call } of [meera, appa]) must(await report(call, postOf(other), 'other'))
  await settle(all)
  const checks = await Promise.all([id, other].map(async (one) => must(await seePost(arjun.call, one))))
  const [byAdmin, byTwo] = checks.map((one) => (one as { check?: unknown }).check)
  expect(byAdmin).toEqual(byTwo)
  expect(byAdmin).toMatchObject({ status: 'held', about: null })
})

it.each<[string, (all: Awaited<ReturnType<typeof family>>, reportId: string) => Promise<unknown>]>([
  ['its author deletes it', ({ arjun, id }) => deletePost(arjun.call, id)],
  ['its author changes it', ({ arjun, id }) => changePost(arjun.call, id, { text: 'Good morning' })],
  ['the report is taken back', ({ meera }, reportId) => takeBackReport(meera.call, reportId)],
])('no admin can look at it once %s', async (_, act) => {
  const all = await family()
  const mine = must(await report(all.meera.call, postOf(all.id), 'threats'))
  const { id: caseId } = await onlyCase(all.lakshmi.call)
  must((await act(all, mine.id)) as never)
  await settle(all)
  expect(await casesOf(all.lakshmi.call)).toEqual([])
  expect(await seeCase(all.lakshmi.call, caseId)).toEqual(NOT_FOUND)
  expect(await lookAt(all.lakshmi.call, caseId)).toEqual(NOT_FOUND)
  expect(await decide(all.lakshmi.call, caseId, 'closed')).toEqual(NOT_FOUND)
})

it('taking back one of two reports opens it, and the admins still see what the other says', async () => {
  const all = await family()
  const { meera, appa, id, lakshmi } = all
  must(await report(meera.call, postOf(id), 'threats'))
  const other = must(await report(appa.call, postOf(id), 'other'))
  must(await takeBackReport(appa.call, other.id))
  await settle(all)
  must(await seePost(appa.call, id))
  expect(await onlyCase(lakshmi.call)).toMatchObject({ about: 'threats', othersCanSee: true })
})

it('for self-harm neither the account nor the circle can be closed', async () => {
  const { meera, appa, id, lakshmi } = await family()
  must(await report(meera.call, postOf(id), 'self_harm'))
  const { id: caseId } = await onlyCase(lakshmi.call)
  for (const of of ['account', 'circle'] as const)
    expect(await shutDown(lakshmi.call, caseId, of, 'now')).toEqual(NOT_FOUND)
  // What somebody else says against its author counts for more.
  must(await report(appa.call, postOf(id), 'threats'))
  expect(await onlyCase(lakshmi.call)).toMatchObject({ about: 'threats' })
  must(await shutDown(lakshmi.call, caseId, 'account', 'now'))
})

it('a picture left open as no threat closes once somebody says that it is intimate, and only once', async () => {
  const all = await family()
  const { world, meera, appa, circle, lakshmi } = all
  const suresh = await relativeIn(world, circle, 'Suresh')
  const { postId } = await picturePost(all, 'the garden')
  must(await report(meera.call, postOf(postId), 'threats'))
  const { id: caseId } = await onlyCase(lakshmi.call)
  must(await decide(lakshmi.call, caseId, 'open'))
  must(await report(appa.call, postOf(postId), 'intimate'))
  await settle(all)
  expect(await seePost(suresh.call, postId)).toEqual(NOT_FOUND)
  expect(await onlyCase(lakshmi.call)).toMatchObject({ id: caseId, about: 'intimate', othersCanSee: false })
  must(await decide(lakshmi.call, caseId, 'open'))
  must(await report(suresh.call, postOf(postId), 'intimate'))
  await settle(all)
  must(await seePost((await relativeIn(world, circle, 'Kavya')).call, postId))
  expect(await casesOf(lakshmi.call)).toEqual([])
})

it('words left open are asked about again once somebody says that they are intimate', async () => {
  const all = await family()
  const { meera, appa, circle, id, lakshmi } = all
  must(await report(meera.call, postOf(id), 'threats'))
  must(await decide(lakshmi.call, (await onlyCase(lakshmi.call)).id, 'open'))
  // Whoever said something else can still say this.
  must(await report(meera.call, postOf(id), 'intimate'))
  await settle(all)
  expect(await seesIn(appa.call, circle)).toEqual([WORDS])
  expect(await onlyCase(lakshmi.call)).toMatchObject({ about: 'intimate', othersCanSee: true })
})

it('whoever said something lighter can still say that it is a threat', async () => {
  const { meera, id, lakshmi } = await family()
  must(await report(meera.call, postOf(id), 'other'))
  expect(await casesOf(lakshmi.call)).toEqual([])
  must(await report(meera.call, postOf(id), 'threats'))
  expect(await onlyCase(lakshmi.call)).toMatchObject({ about: 'threats' })
})

it('no admin decides on their own report, and none sees a case about something of their own', async () => {
  const { world, arjun, meera, circle } = await safeFamily()
  const id = await writes(arjun.call, WORDS, [circle])
  const { first, second } = await twoAdmins(world)
  for (const { id: personId } of [first, second])
    await world.db.query(`insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`, [
      circle.id,
      personId,
    ])
  must(await report(first.call, postOf(id), 'threats'))
  const seen = await onlyCase(first.call)
  expect(seen).toMatchObject({ mayDecide: false, inYourCircle: true })
  expect(await decide(first.call, seen.id, 'open')).toMatchObject({ error: 'not_yours_to_decide' })
  const theirs = await writes(first.call, 'I will come for you', [circle])
  must(await report(meera.call, postOf(theirs), 'threats'))
  expect(await casesOf(first.call)).toHaveLength(1)
  expect(await casesOf(second.call)).toHaveLength(2)
  must(await seePost(arjun.call, id))
})

it('only an admin reads on their own profile that something waits which they may decide', async () => {
  const { world, meera, arjun, circle } = await safeFamily()
  const id = await writes(arjun.call, WORDS, [circle])
  const { first, second } = await twoAdmins(world)
  const reads = async (one: { call: typeof first.call }) => must(await seeProfile(one.call))
  for (const one of [first, second, arjun, meera]) expect(await reads(one)).not.toHaveProperty('somethingWaits')
  await world.db.query(`insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`, [
    circle.id,
    first.id,
  ])
  must(await report(first.call, postOf(id), 'threats'))
  expect(await reads(second)).toMatchObject({ somethingWaits: true })
  for (const one of [first, arjun, meera]) expect(await reads(one)).not.toHaveProperty('somethingWaits')
  must(await decide(second.call, (await onlyCase(second.call)).id, 'open'))
  expect(await reads(second)).not.toHaveProperty('somethingWaits')
})

it('what is reported while it is looked at again waits for the admins once it is there', async () => {
  const all = await family()
  const { arjun, meera, appa, id, lakshmi } = all
  const letGo = holdBack(all)
  must(await changePost(arjun.call, id, { text: 'I will find you' }))
  must(await report(meera.call, postOf(id), 'threats'))
  expect(await casesOf(lakshmi.call)).toEqual([])
  letGo()
  await settle(all)
  must(await seePost(appa.call, id))
  const one = await onlyCase(lakshmi.call)
  expect(one).toMatchObject({ about: 'threats', othersCanSee: true })
  expect(must(await lookAt(lakshmi.call, one.id))).toMatchObject({ words: 'I will find you' })
})

it('its author learns nothing, whatever happens to it until it is closed', async () => {
  const all = await family()
  const { world, arjun, meera, appa, circle, id, lakshmi } = all
  await settle(all)
  const lines = await Promise.all([arjun, appa].map(({ call }) => opensLine(world, call)))
  const heard = lines.map((line) => rings(line))
  const sees = () => Promise.all([arjun, appa].map(({ call }) => found(call, circle)))
  const before = await sees()
  const same = async () => {
    await settle(all)
    expect(await sees()).toEqual(before)
    expect(heard.map((rang) => rang())).toEqual([0, 0])
  }
  must(await report(meera.call, postOf(id), 'threats'))
  await same()
  const { id: caseId } = await onlyCase(lakshmi.call)
  must(await lookAt(lakshmi.call, caseId))
  await same()
  must(await decide(lakshmi.call, caseId, 'open'))
  await same()
})

it('an admin reads what still stands, and not what was taken back', async () => {
  const { meera, appa, id, lakshmi } = await family()
  const first = must(await report(meera.call, postOf(id), 'threats'))
  must(await takeBackReport(meera.call, first.id))
  expect(await casesOf(lakshmi.call)).toEqual([])
  must(await report(appa.call, postOf(id), 'fraud'))
  expect(await onlyCase(lakshmi.call)).toMatchObject({ about: 'fraud', othersCanSee: true })
})

it('one report of a name reaches the admins too, and the name stays', async () => {
  const { arjun, meera, appa, circle, lakshmi } = await family()
  must(await report(meera.call, { kind: 'person', id: arjun.id }, 'threats'))
  expect(await onlyCase(lakshmi.call)).toMatchObject({ kind: 'person', about: 'threats', othersCanSee: true })
  const { members } = must(await appa.call('seeCircle', { circleId: circle.id }))
  expect(members.find(({ id }) => id === arjun.id)?.name).toBe('Arjun')
})

it('a phone in a child’s hand never says that something waits', async () => {
  const { world, arjun, meera, appa, circle, childId } = await calmFamily()
  world.change({ admins: [meera.id] })
  const id = await writes(arjun.call, WORDS, [circle])
  await world.settle()
  must(await report(appa.call, postOf(id), 'threats'))
  expect(must(await seeProfile(meera.call))).toMatchObject({ somethingWaits: true })
  must(await openView(meera.call, childId))
  expect(await seeProfile(meera.call)).toMatchObject({ ok: false, error: 'child_view_open' })
})
