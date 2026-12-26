import { expect, it, vi } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { joins } from '../support/invitations'
import { appaIn, ARJUN, arjunStartsACircle, must } from '../support/people'
import { playsWithTwoPhones } from './support/two-phones'

vi.hoisted(() => {
  globalThis.process.env.DESIGN = 'web-lamp'
})

const played = playsWithTwoPhones('signs-in-there')

/** Whether the name of the first circle lies on top, where it stands. */
const isInSight = `(() => {
  const name = document.querySelector('.hill .name')
  name.scrollIntoView({ block: 'center' })
  const { left, top, height } = name.getBoundingClientRect()
  return [2, height - 2].every((down) => name.contains(document.elementFromPoint(left + 8, top + down)))
})()`

it('Whoever signs in on the page of a circle or a child is asked about somebody new as well', async () => {
  const { origin, local, arjun, appa: another, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const child = must(await createChild(call, circle))
  const invited = must(
    await call('invite', { circleId: circle.id, who: { kind: 'already_here', personId: appaIn(circle) } } as never),
  )
  const joined = { email: 'appa@example.com', password: 'coffee-1968' }
  must(await joins(local.browser(), linkTokenIn(invited.linkUrl ?? ''), joined))

  for (const [phone, at, step] of [
    [arjun, `/circles/${circle.id}`, 'somebody-new.only_them'],
    [another, `/children/${child.id}`, 'child.not-shown'],
  ] as const) {
    await phone.open(`${origin}${at}`)
    await phone.types('sign-in.email', ARJUN.email)
    await phone.types('sign-in.password', ARJUN.password)
    await phone.taps('sign-in.go')
    await phone.sees(step)
  }

  // On home, what is asked must not hide whose circle it is.
  await arjun.open(`${origin}/`)
  await arjun.sees('somebody-new.card')
  await expect.poll(() => arjun.tab.run(isInSight)).toBe(true)
  await told('Arjun', 'is asked at home, and sees the name of the circle')
})
