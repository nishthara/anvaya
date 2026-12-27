import { beforeEach, expect, it } from 'vitest'
import {
  invitationFor,
  invite,
  leaveCircle,
  newPerson,
  PASSWORD,
  relativeIn,
  setRole,
  startAlone,
} from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeCircle, goesForGood } from '../support/closing'
import { asks, tells } from '../support/conversations'
import { accepts } from '../support/invitations'
import { addToJustMe, entriesOf, inJustMe, mine } from '../support/just-me'
import type { Mine } from '../support/just-me'
import { removeLetter, writeTo, writeToAll } from '../support/letters'
import { createMemory, deleteMemory } from '../support/memories'
import { keepChildOut } from '../support/parents'
import { must } from '../support/people'
import { block, report, takeBackReport, unblock } from '../support/safety'
import { childAtHome, herPicture, letItBack, onlyDown, takeDown } from '../support/taken-down'
import { createPost, deletePost, seePost, sharePost, unsharePost, writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

type Circle = Awaited<ReturnType<typeof home>>
const home = async (name: string) => must(await startAlone(arjun.call, name))
const HIDDEN = { ok: false, error: 'not_found' }

let world: World
let arjun: Someone
let meera: Someone
let family: Circle
let cousins: Circle
/** Meera is in both of Arjun's circles. */
beforeEach(async () => {
  world = await createWorld()
  arjun = await newPerson(world, 'Arjun')
  family = await home('Raman family')
  cousins = await home('Cousins')
  meera = await relativeIn(world, family, 'Meera')
  await comes(cousins)
})
async function comes(circle: Circle) {
  must(await invite(arjun.call, circle, 'Meera'))
  must(await accepts(meera.call, await invitationFor(world, 'Meera')))
}
const rows = async () => (await world.db.query('select * from just_me')).rows.length
const remember = async (by: Someone, title: string, circles: Circle[] = []) =>
  must(await createMemory(by.call, { title, circleIds: circles.map(({ id }) => id) })).id

/** One of each that Arjun shared with the family. */
async function oneOfEach() {
  const thread = await asks(meera, family, arjun)
  const turn = await tells(arjun, meera, thread)
  return {
    threadId: thread.id,
    things: [
      mine('post', await writes(arjun.call, 'The beach', [family])),
      mine('turn', turn),
      mine('letter', must(await writeToAll(arjun.call, family, 'For all')).id),
      mine('memory', await remember(arjun, 'Summer', [family])),
    ],
  }
}

it('whatever is deleted or taken back is gone at the next look, and with it that it was added', async () => {
  const { things } = await oneOfEach()
  for (const what of things) must(await addToJustMe(meera.call, what))
  const [post, turn, letter, memory] = things as [Mine, Mine, Mine, Mine]
  must(await deletePost(arjun.call, post.id))
  must(await deleteMemory(arjun.call, memory.id))
  must(await arjun.call('deleteTurn', { turnId: turn.id }))
  expect(await inJustMe(meera.call)).toEqual([letter.id])
  must(await addToJustMe(arjun.call, letter))
  must(await removeLetter(meera.call, letter.id))
  // Hers alone goes. His own copy is still there, and in his Just me.
  expect([await inJustMe(meera.call), await inJustMe(arjun.call), await rows()]).toEqual([[], [letter.id], 1])

  const taken = await writes(arjun.call, 'Taken back', [family])
  must(await addToJustMe(meera.call, mine('post', taken)))
  must(await unsharePost(arjun.call, taken, family))
  expect(await inJustMe(meera.call)).toEqual([])
})

it('what was reported or comes from somebody they blocked is gone while that lasts', async () => {
  const post = await writes(arjun.call, 'The beach', [family])
  must(await addToJustMe(meera.call, mine('post', post)))
  must(await block(meera.call, arjun))
  expect(await inJustMe(meera.call)).toEqual([])
  must(await unblock(meera.call, arjun))
  expect(await inJustMe(meera.call)).toEqual([post])
  must(await report(meera.call, { kind: 'post', id: post }))
  expect(await inJustMe(meera.call)).toEqual([])
  const [sent] = must(await meera.call('seeReports', {})).items
  must(await takeBackReport(meera.call, sent?.id ?? ''))
  expect(await inJustMe(meera.call)).toEqual([post])
})

it('a story that a core member hides is gone, and back when it is shown again', async () => {
  const kavya = await relativeIn(world, family, 'Kavya')
  const { things, threadId } = await oneOfEach()
  const turnId = things[1]?.id as never
  must(await addToJustMe(kavya.call, mine('turn', turnId)))
  must(await setRole(arjun.call, family, meera.id, 'core'))
  must(await arjun.call('takeOutStory', { circleId: family.id, turnId }))
  expect(await inJustMe(kavya.call)).toEqual([])
  must(await arjun.call('showStoryAgain', { circleId: family.id, turnId }))
  expect(await inJustMe(kavya.call)).toEqual([threadId])
})

it('of two circles, one is enough, and coming back brings it back', async () => {
  const both = await writes(arjun.call, 'Both', [family, cousins])
  const one = await writes(arjun.call, 'One', [family])
  for (const id of [both, one]) must(await addToJustMe(meera.call, mine('post', id)))
  must(await leaveCircle(meera.call, family))
  const [left] = await entriesOf(meera.call)
  expect([await inJustMe(meera.call), left?.circles.map(({ id }) => id)]).toEqual([[both], [cousins.id]])
  must(await leaveCircle(meera.call, cousins))
  expect(await inJustMe(meera.call)).toEqual([])
  // They can't be added from outside either, nor looked for.
  expect(await addToJustMe(meera.call, mine('post', both))).toEqual(HIDDEN)
  await comes(family)
  expect((await inJustMe(meera.call)).toSorted()).toEqual([both, one].toSorted())
})

it('what they made in a circle they left, or that is closed, stands there again until they are back', async () => {
  const post = await writes(meera.call, 'My beach', [family])
  const memory = await remember(meera, 'My summer', [family])
  const letters = [
    must(await writeTo(meera.call, family, arjun, 'To him')).id,
    must(await writeTo(arjun.call, family, meera, 'To her')).id,
    must(await writeToAll(meera.call, family, 'To all')).id,
  ]
  must(await writeToAll(arjun.call, family, 'From him to all'))
  expect(await inJustMe(meera.call)).toEqual([])
  must(await leaveCircle(meera.call, family))
  const left = [post, memory, ...letters].toSorted()
  expect((await inJustMe(meera.call)).toSorted()).toEqual(left)
  await comes(family)
  expect(await inJustMe(meera.call)).toEqual([])
  must(await closeCircle(arjun.call, family, 'Raman family', { password: PASSWORD }))
  expect((await inJustMe(meera.call)).toSorted()).toEqual(left)
  must(await bringBack(arjun.call, family))
  expect(await inJustMe(meera.call)).toEqual([])
})

it('a page from a circle they left stays when they share it with another one', async () => {
  const post = await writes(meera.call, 'My beach', [family])
  must(await leaveCircle(meera.call, family))
  must(await sharePost(meera.call, post, cousins))
  expect(await inJustMe(meera.call)).toEqual([post])
})

it('what was taken down in a circle stands in its author’s, and in everybody’s who added it once it is shared anew', async () => {
  const kin = await childAtHome()
  const kavya = await relativeIn(kin.world, kin.circle, 'Kavya')
  const what = await herPicture(kin)
  must(await addToJustMe(kavya.call, what))
  must(await takeDown(kin.meera.call, kin.circle, what))
  expect([await inJustMe(kin.arjun.call), await inJustMe(kavya.call)]).toEqual([[what.id], []])
  const { id } = await onlyDown(kin.arjun.call, what)
  must(await letItBack(kin.meera.call, id))
  expect([await inJustMe(kin.arjun.call), await inJustMe(kavya.call)]).toEqual([[what.id], []])
  must(await sharePost(kin.arjun.call, what.id, kin.circle))
  await kin.world.settle()
  // He shared it from there, so it stays. She had added it, and never took it out.
  expect([await inJustMe(kin.arjun.call), await inJustMe(kavya.call)]).toEqual([[what.id], [what.id]])
})

it('what they write anew where the same words were taken down is seen by nobody there, so it stands in theirs', async () => {
  const { world, arjun, meera, circle } = await childAtHome()
  const says = () => writes(arjun.call, 'Where she goes to school', [circle])
  const first = await says()
  await world.settle()
  must(await takeDown(meera.call, circle, { kind: 'post', id: first }))
  const again = await says()
  await world.settle()
  expect((await seePost(meera.call, again)).ok).toBe(false)
  expect((await inJustMe(arjun.call)).toSorted()).toEqual([first, again].toSorted())
})

it('a no of a parent takes away what is for the child', async () => {
  const kin = await childAtHome()
  const post = must(
    await createPost(kin.meera.call, { text: 'Her first tooth', circleIds: [kin.circle.id], forChildId: kin.child.id }),
  ).id
  must(await addToJustMe(kin.arjun.call, mine('post', post)))
  expect(await inJustMe(kin.arjun.call)).toEqual([post])
  must(await keepChildOut(kin.meera.call, kin.child.id, kin.circle))
  expect(await inJustMe(kin.arjun.call)).toEqual([])
})

it('when a circle is gone for good, nothing says any longer what somebody kept from there', async () => {
  const [one, both] = [await writes(arjun.call, 'One', [family]), await writes(arjun.call, 'Both', [family, cousins])]
  const journal = await writes(meera.call, 'My journal')
  must(await sharePost(meera.call, journal, family))
  for (const id of [one, both]) must(await addToJustMe(meera.call, mine('post', id)))
  must(await closeCircle(arjun.call, family, 'Raman family', { password: PASSWORD }))
  expect(await rows()).toBe(3)
  await goesForGood(world)
  expect([await rows(), (await inJustMe(meera.call)).toSorted()]).toEqual([2, [both, journal].toSorted()])
})
