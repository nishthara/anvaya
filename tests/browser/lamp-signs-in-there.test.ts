import { expect, it, vi } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { createChild } from '../support/children'
import { joins } from '../support/invitations'
import { appaIn, ARJUN, arjunStartsACircle, must } from '../support/people'
import { signsIn } from './support/play'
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

const isReady = `!document.querySelector('[data-step="somebody-new.card"] button').disabled`

/** How the first answer is marked for a keyboard, and what it lies on. */
const lineOfTheFirst = `(() => {
  const button = document.querySelector('[data-step="somebody-new.card"] button')
  button.focus({ focusVisible: true })
  const { outlineStyle, outlineColor } = getComputedStyle(button)
  const isClear = (one) => getComputedStyle(one).backgroundColor === 'rgba(0, 0, 0, 0)'
  let under = button.parentElement
  while (under.parentElement && isClear(under)) under = under.parentElement
  return [outlineStyle, outlineColor, getComputedStyle(under).backgroundColor]
})()`

it('Whoever’s sign-in ran out is asked about somebody new once they signed in again on that page', async () => {
  const { origin, local, arjun, other, told } = played()
  const { arjun: call, circle } = await arjunStartsACircle(local)
  const child = must(await createChild(call, circle))
  const invited = must(
    await call('invite', { circleId: circle.id, who: { kind: 'already_here', personId: appaIn(circle) } } as never),
  )
  const joined = { email: 'appa@example.com', password: 'coffee-1968' }
  must(await joins(local.browser(), linkTokenIn(invited.linkUrl ?? ''), joined))

  for (const [phone, at, step] of [
    [arjun, `/circles/${circle.id}`, 'somebody-new.only_them'],
    [other, `/children/${child.id}`, 'child.not-shown'],
  ] as const) {
    await signsIn({ origin, arjun: phone })
    await phone.tab.ask('Network.clearBrowserCookies')
    // Inside the app, because with the page loaded anew everything begins anew anyway.
    const address = JSON.stringify(at)
    await phone.tab.run(`history.pushState(null, '', ${address}); dispatchEvent(new PopStateEvent('popstate'))`)
    await phone.types('sign-in.email', ARJUN.email)
    await phone.types('sign-in.password', ARJUN.password)
    await phone.taps('sign-in.go')
    await phone.sees(step)
  }

  // On home, what is asked must not hide whose circle it is.
  await arjun.open(`${origin}/`)
  await arjun.sees('somebody-new.card')
  await expect.poll(() => arjun.tab.run(isInSight)).toBe(true)
  // With a keyboard they see where they are, also where the page is light.
  // Its answers are off until the card has looked for itself, and nothing that is off can be reached.
  await expect.poll(() => arjun.tab.run(isReady), { timeout: 10_000 }).toBe(true)
  const [style, line, paper] = (await arjun.tab.run(lineOfTheFirst)) as [string, string, string]
  expect(style).toBe('solid')
  expect(line).not.toBe(paper)
  await told('Arjun', 'is asked at home, and sees the name of the circle')
}, 120_000)
