import { expect, it, vi } from 'vitest'
import { startAlone } from '../support/circles'
import { seeClosedCircles } from '../support/closing'
import { ARJUN, appaIn, arjunStartsACircle, ask, must, QUESTION } from '../support/people'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('deleting')

it('Arjun deletes a circle after typing its name and his password, and brings it back', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  must(await ask(call, { circleId: circle.id, tellerId: appaIn(circle), question: QUESTION, withoutJoining: false }))
  const text = async () => String(await arjun.tab.run('document.querySelector("main").innerText'))
  const fits = async () => {
    await arjun.holds(360, 640)
    await arjun.needsLetters(32)
    expect(await arjun.tab.run('document.documentElement.scrollWidth')).toBe(360)
    await arjun.needsLetters(16)
    await arjun.holds(390, 844)
  }
  await signsIn({ origin, arjun })

  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.taps('care.open')
  await arjun.taps('circle.delete')
  await arjun.sees('delete.name')
  const before = await text()
  for (const said of [
    'at once, for everybody',
    'can bring it back',
    "don't come back with it",
    'keeps their own posts',
  ])
    expect(before).toContain(said)
  await fits()
  await told('Arjun', 'is told what goes')
  await arjun.types('delete.name', 'Another family')
  await arjun.types('delete.password', ARJUN.password)
  await arjun.taps('delete.yes')
  await expect.poll(text).toContain("That isn't the name of this circle.")
  expect(must(await seeClosedCircles(call)).items).toEqual([])
  await told('Arjun', 'typed another name')

  await arjun.open(`${origin}/circles/${circle.id}/delete`)
  await arjun.types('delete.name', circle.name)
  await arjun.types('delete.password', 'not-his-password')
  await arjun.taps('delete.yes')
  await expect.poll(text).toContain("That didn't show that it is you.")
  expect(must(await seeClosedCircles(call)).items).toEqual([])
  await arjun.open(`${origin}/circles/${circle.id}/care`)
  await arjun.sees('circle.delete')

  // He begins again, because nothing that he typed is kept.
  await arjun.open(`${origin}/circles/${circle.id}/delete`)
  await arjun.types('delete.name', circle.name)
  await arjun.types('delete.password', ARJUN.password)
  await arjun.taps('delete.yes')
  await arjun.sees('delete.done')
  await told('Arjun', 'has deleted it')
  expect(must(await seeClosedCircles(call)).items).toMatchObject([{ id: circle.id }])

  await arjun.taps('deleted.open')
  await arjun.taps('deleted.bring-back')
  await arjun.sees('deleted.yes')
  await fits()
  await told('Arjun', 'is asked before it comes back')
  await arjun.taps('deleted.yes')
  await arjun.sees('deleted.back')
  await told('Arjun', 'has it back')
  await arjun.taps('deleted.back')
  await arjun.taps('care.open')
  await arjun.sees('circle.delete')
  expect(must(await seeClosedCircles(call)).items).toEqual([])

  // Nothing is in this one, and nobody else, so a plain yes is enough. That it is empty isn't said.
  const alone = must(await startAlone(call, 'Only a try'))
  await arjun.open(`${origin}/circles/${alone.id}/delete`)
  await arjun.sees('delete.yes')
  expect(await arjun.isThere('delete.name')).toBe(false)
  expect(await text()).not.toMatch(/empty/iu)
  await told('Arjun', 'could delete another one with one yes')
}, 180_000)
