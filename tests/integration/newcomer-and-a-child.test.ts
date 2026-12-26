import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NOTHING, waitIsOver, watches } from '../support/calm'
import { removeChild } from '../support/children'
import { leaveCircle, relativeIn, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { asks, says } from '../support/gatherings'
import { accepts } from '../support/invitations'
import { seeLetter, sendLetter } from '../support/letters'
import { opensLine, rings } from '../support/live-line'
import { createMemory, put } from '../support/memories'
import {
  allowChild,
  askParent,
  becomeParent,
  childrenIn,
  keepChildOut,
  keepFromNewcomer,
  letNewcomerSee,
  letsAllSee,
  seeNewcomers,
  stepBack,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { found } from '../support/safety'
import { childs, setMyTag, tagSeen } from '../support/tags'
import { seePost, seePostSharing, sharePost, writes } from '../support/timelines'

/** SPEC 30.20 to 30.22: whoever comes into a circle after a parent's yes sees nothing of the child until every parent says so. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })
const NOT_FOUND = { ok: false, error: 'not_found' }
const EMPTY = { items: [], next: null }

let on: TwoCircles
let made: { post: string; letter: string; question: string }
beforeEach(async () => {
  on = await twoCircles()
  const { world, meera, arjun, suresh, cousins, child } = on
  must(await allowChild(meera.call, child.id, cousins))
  const about = { forChildId: child.id }
  const post = await writes(meera.call, 'Her first step', [cousins], about)
  const memory = { title: 'Our year', text: null, happened: null, things: [put('post', post)], circleIds: [cousins.id] }
  const question = must(await asks(meera.call, cousins, suresh, 'Which swing was it?', about)).thread.id
  const story = await says(suresh.call, question, 'The red one, dear Bujji.')
  must(await meera.call('confirmSpeaker', { turnId: story.id }))
  must(await createMemory(meera.call, memory))
  made = { post, letter: '', question }
  must(await setMyTag(arjun.call, cousins, childs(child.id, 'uncle')))
  await world.settle()
})

const words = ['Bujji', 'first step', 'Which swing', 'red one', 'Dear all']
const comes = async (name: string): Promise<Someone> => {
  const somebody = await relativeIn(on.world, on.cousins, name)
  made.letter ||= must(
    await sendLetter(on.meera.call, on.cousins, { to: 'everyone', text: 'Dear all', forChildId: on.child.id }),
  ).id
  await on.world.settle()
  await on.world.tick()
  return somebody
}

/** Everything of the child's there, as this person finds it. */
async function finds({ call }: Someone) {
  const { cousins, arjun } = on
  return {
    listed: must(await childrenIn(call, cousins)).items.length === 1,
    post: (await seePost(call, made.post)).ok,
    letter: (await seeLetter(call, made.letter)).ok,
    question: (await send(call, 'seeThread', { threadId: made.question })).ok,
    tag: (await tagSeen(call, cousins, arjun.id)) === 'Bujji’s uncle',
  }
}
const all = (is: boolean) => ({ listed: is, post: is, letter: is, question: is, tag: is })
const newId = async (call = on.meera.call) => must(await seeNewcomers(call)).items[0]?.id ?? ''

describe('30.20 somebody who comes later', () => {
  it('finds nothing of the child, and nothing that says so', async () => {
    const { child, cousins } = on
    const ravi = await comes('Ravi')
    expect(await finds(ravi)).toEqual(all(false))
    const theirs = await found(ravi.call, cousins)
    for (const what of [...words, child.id, made.post, made.question]) expect(theirs).not.toContain(what)
    // What isn't the child's is theirs as anybody's.
    expect(theirs).toContain('Our year')
    expect(await tagSeen(ravi.call, cousins, on.arjun.id)).toBe('uncle')
    expect(must(await seeNewcomers(ravi.call))).toEqual(EMPTY)
  })

  it('hears of a child there what they would hear if there were none', async () => {
    const { child, cousins } = on
    const ravi = await comes('Ravi')
    expect(await setMyTag(ravi.call, cousins, childs(child.id, 'uncle'))).toEqual(NOT_FOUND)
    for (const id of [child.id, crypto.randomUUID()]) {
      expect(await letNewcomerSee(ravi.call, id, await newId())).toEqual(NOT_FOUND)
      expect(await keepFromNewcomer(ravi.call, id, await newId())).toEqual(NOT_FOUND)
    }
  })

  it('takes nothing from whoever was there', async () => {
    await comes('Ravi')
    expect(await finds(on.suresh)).toEqual(all(true))
    expect(await finds(on.meera)).toMatchObject({ listed: true, post: true, question: true })
  })

  it('isn’t among those who will see what is shared for the child', async () => {
    const { meera, cousins, child } = on
    const ravi = await comes('Ravi')
    const people = async (postId: string) =>
      must(await seePostSharing(meera.call, postId, cousins)).people.map(({ personId }) => personId)
    const hers = await writes(meera.call, 'Another step', [], { forChildId: child.id })
    const other = await writes(meera.call, 'The weather')
    expect(await people(hers)).not.toContain(ravi.id)
    expect(await people(other)).toContain(ravi.id)
  })

  it('hears no ring for what they can’t see', async () => {
    const { world, meera, suresh, cousins, child } = on
    const ravi = await comes('Ravi')
    const [ring, hers, hears] = [
      rings(await opensLine(world, ravi.call)),
      rings(await opensLine(world, suresh.call)),
      await watches(ravi.call),
    ]
    await writes(meera.call, 'Her second step', [cousins], { forChildId: child.id })
    await world.settle()
    expect(ring()).toBe(0)
    expect(hers()).toBeGreaterThan(0)
    must(await keepChildOut(meera.call, child.id, cousins))
    await world.settle()
    expect(ring()).toBe(0)
    expect(await hears()).toMatchObject(NOTHING)
  })
})

describe('30.21 the parents', () => {
  it('are told who is new, and one yes opens all of it for that one alone', async () => {
    const { world, meera, child, cousins } = on
    const ravi = await comes('Ravi')
    const leela = await comes('Leela')
    const { items } = must(await seeNewcomers(meera.call))
    expect(items).toMatchObject([
      {
        child: { id: child.id, name: 'Bujji' },
        circle: { id: cousins.id, name: 'Cousins' },
        person: { personId: ravi.id, name: 'Ravi' },
        saidYes: false,
        isLater: false,
        isUnconfirmed: false,
        waitsFor: [],
      },
      { person: { personId: leela.id } },
    ])
    const hears = await watches(ravi.call)
    must(await letNewcomerSee(meera.call, child.id, items[0]?.id ?? ''))
    await world.tick()
    expect(await hears()).toMatchObject({ startAnew: false, hasNew: true })
    expect(await finds(ravi)).toEqual(all(true))
    expect(await finds(leela)).toEqual(all(false))
    expect(must(await seeNewcomers(meera.call)).items).toHaveLength(1)
  })

  it('can say not now, which nobody hears, and yes later', async () => {
    const { meera, child } = on
    const ravi = await comes('Ravi')
    const id = await newId()
    must(await keepFromNewcomer(meera.call, child.id, id))
    expect(await finds(ravi)).toEqual(all(false))
    expect(must(await seeNewcomers(meera.call)).items).toMatchObject([{ id, isLater: true, saidYes: false }])
    must(await letNewcomerSee(meera.call, child.id, id))
    await on.world.tick()
    expect(await finds(ravi)).toEqual(all(true))
    expect(await keepFromNewcomer(meera.call, child.id, id)).toEqual(NOT_FOUND)
  })

  it('open nothing for a newcomer by saying the old yes again', async () => {
    const ravi = await comes('Ravi')
    must(await allowChild(on.meera.call, on.child.id, on.cousins))
    expect(await finds(ravi)).toEqual(all(false))
  })

  it('both have to say yes when both are there, and each hears only whose is missing', async () => {
    const { world, meera, arjun, child, cousins } = on
    must(await askParent(meera.call, child.id, arjun))
    must(await becomeParent(arjun.call, child.id, [cousins]))
    const ravi = await comes('Ravi')
    const id = await newId()
    must(await keepFromNewcomer(arjun.call, child.id, id))
    must(await letNewcomerSee(meera.call, child.id, id))
    expect(await finds(ravi)).toEqual(all(false))
    expect(must(await seeNewcomers(meera.call)).items).toMatchObject([
      { saidYes: true, isLater: false, waitsFor: [{ personId: arjun.id }] },
    ])
    must(await letNewcomerSee(arjun.call, child.id, id))
    await world.tick()
    expect(await finds(ravi)).toEqual(all(true))
    for (const { call } of [meera, arjun]) expect(must(await seeNewcomers(call))).toEqual(EMPTY)
  })

  it('who aren’t in that circle hear no name, and leave it to the other', async () => {
    const { world, meera, arjun, child, cousins } = on
    must(await askParent(meera.call, child.id, arjun))
    must(await becomeParent(arjun.call, child.id, [cousins]))
    must(await leaveCircle(arjun.call, cousins))
    must(await allowChild(arjun.call, child.id, cousins))
    const ravi = await comes('Ravi')
    const { items } = must(await seeNewcomers(arjun.call))
    expect(items).toMatchObject([{ person: null, saidYes: false, waitsFor: [{ personId: meera.id }] }])
    expect(JSON.stringify(items)).not.toContain(ravi.id)
    for (const answer of [letNewcomerSee, keepFromNewcomer])
      expect(await answer(arjun.call, child.id, items[0]?.id ?? '')).toEqual(NOT_FOUND)
    must(await letNewcomerSee(meera.call, child.id, items[0]?.id ?? ''))
    await world.tick()
    expect(await childrenIn(ravi.call, cousins)).toMatchObject({ data: { items: [{ id: child.id }] } })
    expect(must(await seeNewcomers(arjun.call))).toEqual(EMPTY)
  })
})

describe('30.21 what was hidden from a newcomer stays hidden from them', () => {
  const ENDS: Record<string, () => Promise<unknown>> = {
    'when a parent says no to the circle': async () => must(await keepChildOut(on.meera.call, on.child.id, on.cousins)),
    'when the profile is removed': async () => must(await removeChild(on.meera.call, on.child.id)),
    'when whoever made it steps back': async () => must(await stepBack(on.meera.call, on.child.id)),
  }
  it.each(Object.keys(ENDS))('%s', async (how) => {
    const { world, meera, arjun, suresh, cousins, child } = on
    if (how.endsWith('steps back')) {
      must(await askParent(meera.call, child.id, arjun))
      must(await becomeParent(arjun.call, child.id, [cousins]))
    }
    const ravi = await comes('Ravi')
    const hears = await watches(ravi.call)
    await ENDS[how]?.()
    await world.settle()
    await world.tick()
    expect(await finds(ravi)).toEqual(all(false))
    const theirs = await found(ravi.call, cousins)
    for (const what of [...words, made.post, made.question]) expect(theirs).not.toContain(what)
    expect(await hears()).toMatchObject(NOTHING)
    // For whoever was there it goes on as ever.
    expect(await finds(suresh)).toMatchObject({ question: true, letter: true })
  })
})

it('a post that is shared there again after a no is a new one for everybody whom a parent has let in since', async () => {
  const { world, meera, cousins, child } = on
  const ravi = await comes('Ravi')
  must(await keepChildOut(meera.call, child.id, cousins))
  must(await allowChild(meera.call, child.id, cousins))
  expect((await seePost(ravi.call, made.post)).ok).toBe(false)
  must(await sharePost(meera.call, made.post, cousins))
  await waitIsOver(world)
  expect((await seePost(ravi.call, made.post)).ok).toBe(true)
  // What they were kept from as somebody new, and nobody has shared anew.
  expect((await seeLetter(ravi.call, made.letter)).ok).toBe(false)
})

it('whoever was there keeps a letter that has landed, after a no and also when the profile goes later', async () => {
  const { world, meera, suresh, cousins, child } = on
  await comes('Ravi')
  must(await keepChildOut(meera.call, child.id, cousins))
  expect((await seeLetter(suresh.call, made.letter)).ok).toBe(true)
  must(await removeChild(meera.call, child.id))
  await world.settle()
  expect((await seeLetter(suresh.call, made.letter)).ok).toBe(true)
})

describe('30.22 whoever comes back', () => {
  it('is new again, and an answer about the last time opens nothing', async () => {
    const { world, meera, suresh, cousins, child } = on
    const comesBack = async () => {
      const who = { kind: 'new', name: 'Suresh', callName: 'Suresh', language: 'ta-IN' }
      const { linkUrl } = must(await send<{ linkUrl: string }>(meera.call, 'invite', { circleId: cousins.id, who }))
      must(await accepts(suresh.call, linkUrl.split('#')[1] ?? ''))
      await world.settle()
    }
    await comes('Leela')
    expect(await finds(suresh)).toEqual(all(true))
    must(await leaveCircle(suresh.call, cousins))
    await comesBack()
    expect(await finds(suresh)).toMatchObject({ listed: false, post: false, letter: false, tag: false })
    const theirs = await found(suresh.call, cousins)
    for (const what of ['first step', 'Which swing', child.id]) expect(theirs).not.toContain(what)
    // What they said themselves stays theirs.
    const thread = JSON.stringify(must(await send(suresh.call, 'seeThread', { threadId: made.question })))
    expect(thread).toContain('red one')
    expect(thread).not.toContain('Which swing')
    const old =
      must(await seeNewcomers(meera.call)).items.find(({ person }) => person?.personId === suresh.id)?.id ?? ''
    must(await leaveCircle(suresh.call, cousins))
    await comesBack()
    expect(await letNewcomerSee(meera.call, child.id, old)).toEqual(NOT_FOUND)
    await letsAllSee(meera.call, child.id)
    await world.tick()
    expect(await finds(suresh)).toMatchObject({ listed: true, post: true, letter: true, tag: true })
  })
})
