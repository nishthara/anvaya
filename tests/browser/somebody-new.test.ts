import { expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { joins } from '../support/invitations'
import { appaIn, arjunStartsACircle, must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { signsIn } from './support/play'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('somebody-new')

it('Arjun is asked once about whoever took Appa’s place, and can let him see the child later', async () => {
  const { origin, local, arjun, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const child = must(await createChild(call, circle))
  const invited = must(
    await call('invite', { circleId: circle.id, who: { kind: 'already_here', personId: appaIn(circle) } } as never),
  )
  const appa = local.browser()
  must(await joins(appa, linkTokenIn(invited.linkUrl ?? ''), { email: 'appa@example.com', password: 'coffee-1968' }))
  const seesChild = async () => must(await appa('seeCircleChildren', { circleId: circle.id })).items.length === 1
  const text = async () => String(await arjun.tab.run('document.querySelector("main").innerText'))

  await signsIn({ origin, arjun })
  await arjun.sees('somebody-new.card')
  expect(await arjun.says('somebody-new.card')).toContain('is new in Raman family')
  await fitsLargeLetters(arjun)
  await told('Arjun', 'is asked at home about whoever took the place')
  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.sees('somebody-new.only_them')
  await told('Arjun', 'is asked the same on the page of the circle')
  await arjun.taps('somebody-new.only_them')
  await expect.poll(text).toContain('Thank you.')
  expect(await arjun.isThere('somebody-new.card')).toBe(false)
  expect(await seesChild()).toBe(false)
  await told('Arjun', 'has said that it is Appa, but not the child yet')

  await arjun.open(`${origin}/`)
  await arjun.sees('home.ask')
  expect(await arjun.isThere('somebody-new.card')).toBe(false)

  await arjun.open(`${origin}/children/${child.id}`)
  await arjun.sees('child.let-see')
  expect(await arjun.says('child.not-shown')).toContain('Not shown')
  await told('Arjun', 'reads who does not see the child yet')
  await arjun.taps('child.let-see')
  await expect.poll(seesChild).toBe(true)
  await expect.poll(text).toMatch(/sees .+ now\./)
  expect(await arjun.isThere('child.not-shown')).toBe(false)
  await told('Arjun', 'has let him see the child')
})
