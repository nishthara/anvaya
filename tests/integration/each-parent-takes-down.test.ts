import type { SafetyThing } from '@anvaya/shared'
import { describe, expect, it, vi } from 'vitest'
import { createChild } from '../support/children'
import { createMemory, put, shareMemory } from '../support/memories'
import { allowChild, askParent, becomeParent, bothParents } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { decide, NOT_FOUND, onlyCase, twoAdmins } from '../support/safety'
import type { Someone } from '../support/circles'
import { askAdmins, childAtHome, onlyDown, takeDown } from '../support/taken-down'
import { sharePost, writes } from '../support/timelines'

/** SPEC 30.18: what an admin let back stays for the parents it was about. Any other parent still answers for their own child. */
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

/** Arjun and Raman have a child too, who is at home as well as Meera's. */
async function twoFamilies() {
  const family = await childAtHome()
  const { arjun, appa, circle } = family
  const child = must(await createChild(arjun.call, circle))
  must(await allowChild(arjun.call, child.id, circle))
  must(await askParent(arjun.call, child.id, appa))
  must(await becomeParent(appa.call, child.id, [circle]))
  return { ...family, theirs: child }
}

const makes = {
  async post({ appa, circle }: TwoCircles, forChildId?: string) {
    return writes(appa.call, 'All of them', [circle], forChildId ? { forChildId } : {})
  },
  async memory(family: TwoCircles, forChildId?: string) {
    const things = [put('post', await makes.post(family, forChildId))]
    await family.world.settle()
    return must(await createMemory(family.appa.call, { title: 'Our year', things, circleIds: [family.circle.id] })).id
  },
}

/** Raman asks the admins, one of them says yes, and Raman shares it once more. */
async function comesBack(
  { world, appa, circle }: TwoCircles,
  admin: Someone,
  what: { kind: 'post' | 'memory'; id: string },
) {
  must(await askAdmins(appa.call, (await onlyDown(appa.call, what)).id))
  must(await decide(admin.call, (await onlyCase(admin.call)).id, 'open'))
  must(await (what.kind === 'post' ? sharePost : shareMemory)(appa.call, what.id, circle))
  await world.settle()
}

describe.each(['post', 'memory'] as const)('a %s that an admin let back after Meera took it down', (kind) => {
  async function backAgain(family: TwoCircles, forChildId?: string) {
    const { first } = await twoAdmins(family.world)
    const what = { kind, id: await makes[kind](family, forChildId) } satisfies SafetyThing
    await family.world.settle()
    must(await takeDown(family.meera.call, family.circle, what))
    await comesBack(family, first, what)
    expect(await takeDown(family.meera.call, family.circle, what)).toEqual(NOT_FOUND)
    return what
  }

  it('can be taken down by a parent of another child it was made for', async () => {
    const family = await twoFamilies()
    const what = await backAgain(family, family.theirs.id)
    must(await takeDown(family.arjun.call, family.circle, what))
  })

  it('also when they are a parent of Meera’s child too', async () => {
    const family = await twoFamilies()
    await bothParents(family, [family.circle])
    const what = await backAgain(family, family.theirs.id)
    must(await takeDown(family.arjun.call, family.circle, what))
  })

  it('stays for the other parent of Meera’s child, when it was made for no other', async () => {
    const family = await childAtHome()
    await bothParents(family, [family.circle])
    const what = await backAgain(family)
    expect(await takeDown(family.arjun.call, family.circle, what)).toEqual(NOT_FOUND)
  })
})
