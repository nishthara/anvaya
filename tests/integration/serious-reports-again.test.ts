import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { leaveCircle, relativeIn, updateProfile } from '../support/circles'
import type { Someone } from '../support/circles'
import { must } from '../support/people'
import {
  admin,
  BAD,
  casesOf,
  decide,
  dispute,
  lookAt,
  NOT_FOUND,
  onlyCase,
  picturePost,
  postOf,
  report,
  safeFamily,
  shutDown,
  takeBackReport,
} from '../support/safety'
import type { SafeFamily } from '../support/safety'
import { changePost, seePost, writes } from '../support/timelines'

/** SPEC 22.5, 22.8 and 22.10: what an admin reads is what somebody still says, of what others can still see. */
vi.setConfig({ testTimeout: 60_000 })
const HOME = { language: 'en-IN', city: null, timeZone: null } as const
let family: SafeFamily
let [suresh, kavya, lakshmi]: Someone[] = []
let id = ''
beforeEach(async () => {
  family = await safeFamily()
  const { world, circle } = family
  suresh = await relativeIn(world, circle, 'Suresh')
  kavya = await relativeIn(world, circle, 'Kavya')
  lakshmi = await admin(world)
  id = await writes(family.arjun.call, 'You will be sorry', [circle])
  await settle()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const settle = async () => {
  await family.world.settle()
  await family.world.tick()
}
const the = (one: Someone | undefined): Someone => {
  if (!one) throw new Error('Nobody')
  return one
}
const cases = () => casesOf(the(lakshmi).call)
const only = () => onlyCase(the(lakshmi).call)
const shuts = (caseId: string, of: 'account' | 'circle' = 'account') => shutDown(the(lakshmi).call, caseId, of, 'now')
const decides = async (decision: 'open' | 'closed') => {
  const { id: caseId } = await only()
  must(await decide(the(lakshmi).call, caseId, decision))
  await settle()
  return caseId
}
const says = async (one: Someone | undefined, category: Parameters<typeof report>[2], what = postOf(id)) => {
  const said = must(await report(the(one).call, what, category))
  await settle()
  return said.id
}
const takesBack = async (one: Someone | undefined, reportId: string) => {
  must(await takeBackReport(the(one).call, reportId))
  await settle()
}

describe('a report that was taken back', () => {
  beforeEach(async () => {
    await takesBack(family.meera, await says(family.meera, 'threats'))
    expect(await cases()).toEqual([])
    await says(family.meera, 'self_harm')
  })

  it('counts no more once two people close it', async () => {
    await says(suresh, 'other')
    const one = await only()
    expect(one).toMatchObject({ about: 'self_harm', othersCanSee: false })
    for (const of of ['account', 'circle'] as const) expect(await shuts(one.id, of)).toEqual(NOT_FOUND)
  })

  it.each(['open', 'closed'] as const)('counts no more once an admin said %s', async (decision) => {
    const caseId = await decides(decision)
    expect(await shuts(caseId)).toEqual(NOT_FOUND)
  })
})

it('what an admin answered stays what it was about when everybody takes back what they said', async () => {
  await takesBack(family.meera, await says(family.meera, 'threats'))
  const mine = await says(family.appa, 'self_harm')
  const caseId = await decides('closed')
  await takesBack(family.appa, mine)
  expect(await shuts(caseId)).toEqual(NOT_FOUND)
})

it('a question of its author ends once the report is taken back and it is open again', async () => {
  const mine = await says(family.meera, 'threats')
  await says(family.appa, 'other')
  must(await dispute(family.arjun.call, postOf(id)))
  await takesBack(family.meera, mine)
  must(await seePost(the(kavya).call, id))
  expect(await cases()).toEqual([])
  await says(suresh, 'fraud')
  expect(await only()).toMatchObject({ why: 'reported', about: 'fraud', othersCanSee: false })
})

describe('a name', () => {
  const name = async (to: string) => {
    must(await updateProfile(family.arjun.call, { ...HOME, name: to }))
    await settle()
  }
  const reads = async () => {
    const { members } = must(await family.appa.call('seeCircle', { circleId: family.circle.id }))
    return members.find((one) => one.id === family.arjun.id)?.name
  }
  const newer = async (how: string) => {
    if (how === 'looked at') family.world.safety.broken.add('look')
    await name(how === 'held' ? `Something ${BAD}` : 'Arjun R')
  }
  const what = () => ({ kind: 'person', id: family.arjun.id }) as const

  it.each(['held', 'looked at'])('that others read is there for the admins while a newer one is %s', async (how) => {
    await name('I will find you')
    await newer(how)
    await says(family.meera, 'threats', what())
    const one = await only()
    expect(one).toMatchObject({ about: 'threats', othersCanSee: true })
    expect(must(await lookAt(the(lakshmi).call, one.id))).toMatchObject({ words: 'I will find you' })
    await decides('open')
    expect([await reads(), await cases()]).toEqual(['I will find you', []])
    await says(suresh, 'violence', what())
    expect([await reads(), await cases()]).toEqual(['I will find you', []])
  })

  it('is closed for everybody, and the newer one is looked at all the same', async () => {
    await name('I will find you')
    await newer('looked at')
    await says(family.meera, 'threats', what())
    await decides('closed')
    expect([await reads(), await cases()]).toEqual(['?', []])
    family.world.safety.broken.clear()
    await name('Arjun S')
    expect(await reads()).toBe('Arjun S')
  })

  it('that nobody reads any more is there for no admin, whatever waits now', async () => {
    await name('I will find you')
    await says(family.meera, 'threats', what())
    const { id: caseId } = await only()
    await name('Arjun S')
    await newer('held')
    expect(await cases()).toEqual([])
    expect(await lookAt(the(lakshmi).call, caseId)).toEqual(NOT_FOUND)
    expect(await shuts(caseId)).toEqual(NOT_FOUND)
  })
})

describe('left open as no threat, and then said to be intimate', () => {
  let picture = ''
  beforeEach(async () => {
    picture = (await picturePost(family, 'the garden')).postId
    await settle()
    await says(family.meera, 'threats', postOf(picture))
    await decides('open')
  })
  const isOpen = async () => (await seePost(the(kavya).call, picture)).ok

  it('it stays open once that is taken back, whatever ordinary is said afterwards', async () => {
    const mine = await says(family.appa, 'intimate', postOf(picture))
    expect([await isOpen(), (await only()).about]).toEqual([false, 'intimate'])
    await takesBack(family.appa, mine)
    expect([await isOpen(), await cases()]).toEqual([true, []])
    for (const one of [family.appa, suresh]) await says(one, 'other', postOf(picture))
    expect([await isOpen(), await cases()]).toEqual([true, []])
  })

  it('it is asked about once more when somebody else says so, until an admin has answered that', async () => {
    await takesBack(family.appa, await says(family.appa, 'intimate', postOf(picture)))
    const mine = await says(suresh, 'intimate', postOf(picture))
    expect([await isOpen(), (await only()).about]).toEqual([false, 'intimate'])
    await decides('open')
    await takesBack(suresh, mine)
    await says(family.appa, 'intimate', postOf(picture))
    expect([await isOpen(), await cases()]).toEqual([true, []])
  })
})

it('a case that began with a threat says that it is about a child once somebody does', async () => {
  await says(family.meera, 'threats')
  await says(family.appa, 'child_sexual')
  expect(await only()).toMatchObject({ why: 'child', about: 'child_sexual' })
})

describe('once its author has changed it', () => {
  const NEW = 'You will really be sorry'
  const changes = async () => {
    must(await changePost(family.arjun.call, id, { text: NEW }))
    await settle()
  }

  it('nobody closes an account for what it said before, and a new report is a new case', async () => {
    await says(family.meera, 'threats')
    const { id: caseId } = await only()
    await changes()
    expect(await shuts(caseId)).toEqual(NOT_FOUND)
    await says(family.appa, 'threats')
    const one = await only()
    expect(one.id).not.toBe(caseId)
    must(await shuts(one.id))
  })

  it('whoever reported it can say the same of the new words, once', async () => {
    const first = await says(family.meera, 'threats')
    await changes()
    expect(await cases()).toEqual([])
    expect(await says(family.meera, 'threats')).toBe(first)
    const one = await only()
    expect(must(await lookAt(the(lakshmi).call, one.id))).toMatchObject({ words: NEW })
    await says(family.meera, 'threats')
    expect(await only()).toEqual(one)
  })

  it('what they say of the new words is what counts for those', async () => {
    await says(family.meera, 'threats')
    await changes()
    await says(family.meera, 'self_harm')
    expect(await only()).toMatchObject({ about: 'self_harm' })
  })

  it('whoever has left says more only of the words that they saw', async () => {
    await says(family.meera, 'other')
    must(await leaveCircle(family.meera.call, family.circle))
    must(await report(family.meera.call, postOf(id), 'fraud'))
    expect(await only()).toMatchObject({ about: 'fraud' })
    await changes()
    expect(await report(family.meera.call, postOf(id), 'threats')).toEqual(NOT_FOUND)
    must(await report(family.meera.call, postOf(id), 'fraud'))
    await settle()
    expect(await cases()).toEqual([])
  })
})

it('the admins hear of what is reported after something was taken back, but not without end from one person', async () => {
  const { sent } = family.world.email
  const before = sent.length
  await takesBack(family.meera, await says(family.meera, 'threats'))
  await says(family.appa, 'self_harm')
  expect(sent).toHaveLength(before + 2)
  // Of what one person says, five a day and one that says more is waiting.
  for (let times = 0; times < 8; times += 1) await takesBack(family.meera, await says(family.meera, 'threats'))
  expect(sent).toHaveLength(before + 2)
  const other = await writes(family.arjun.call, 'Something else', [family.circle])
  await settle()
  for (let times = 0; times < 9; times += 1) await takesBack(suresh, await says(suresh, 'threats', postOf(other)))
  expect(sent).toHaveLength(before + 2 + 6)
})
