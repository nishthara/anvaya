import { updateProfile, relativeIn, seeProfile } from './circles'
import type { Someone } from './circles'
import { sends } from './media'
import { must } from './people'
import { admin, badPicture, casesOf, decide, dispute, onlyCase, report, safeFamily, takeBackReport } from './safety'
import type { Checked } from './safety'

export const NAME = 'I will find you'
export const PUNE = { name: 'Pune', country: 'IN' }
export const DELHI = { name: 'Delhi', country: 'IN' }
export const NO_CITY = { language: 'en-IN', city: null, timeZone: null } as const

/** Arjun, whose name somebody reports, and Lakshmi, who is an admin. Each waits until everything is done. */
export async function namedFamily() {
  const family = await safeFamily()
  const { world, arjun, meera, circle } = family
  const suresh = await relativeIn(world, circle, 'Suresh')
  const kavya = await relativeIn(world, circle, 'Kavya')
  const lakshmi = await admin(world)
  const what = { kind: 'person', id: arjun.id } as const
  const settle = async () => {
    await world.settle()
    await world.tick()
  }
  const cases = () => casesOf(lakshmi.call)
  const seen = async () => {
    const { members } = must(await meera.call('seeCircle', { circleId: circle.id }))
    return members.find((one) => one.id === arjun.id)
  }
  return {
    ...family,
    ...{ suresh, kavya, lakshmi, what, settle, cases, seen },
    reads: async () => (await seen())?.name,
    check: async () => (must(await seeProfile(arjun.call)) as Checked).check,
    picture: (of: string) => sends(world, arjun.call, badPicture(of), { contentType: 'image/jpeg' }),
    async about(category: string) {
      const one = (await cases()).find((each) => each.about === category)
      if (!one) throw new Error(`No case about ${category}`)
      return one
    },
    async says(one: Someone, category: Parameters<typeof report>[2]) {
      const { id } = must(await report(one.call, what, category))
      await settle()
      return id
    },
    async takesBack(one: Someone, id: string) {
      must(await takeBackReport(one.call, id))
      await settle()
    },
    async decides(decision: 'open' | 'closed', id?: string) {
      must(await decide(lakshmi.call, id ?? (await onlyCase(lakshmi.call)).id, decision))
      await settle()
    },
    async is(more: object) {
      must(await updateProfile(arjun.call, { ...NO_CITY, name: NAME, ...more }))
      await settle()
    },
    async asks() {
      must(await dispute(arjun.call, what))
      await settle()
    },
  }
}
