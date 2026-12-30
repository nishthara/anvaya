import { beforeAll, expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { seeProfile } from '../support/circles'
import { joins } from '../support/invitations'
import { must } from '../support/people'
import { report } from '../support/safety'
import { arjunAndPaati, fitsLargeLetters, signsInWith } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const LAKSHMI = { name: 'Lakshmi', email: 'lakshmi@example.com', password: 'jasmine-1996', language: 'en-IN' } as const
const played = playsWithTwoPhones('name-or-picture', { admin: LAKSHMI })
let family: Awaited<ReturnType<typeof arjunAndPaati>>
beforeAll(async () => {
  family = await arjunAndPaati(played())
}, 90_000)

const BOTH = 'The name and the picture can be seen again once both have an answer.'
const CHOOSES = `(async () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 600 })
  canvas.getContext('2d').fillRect(0, 0, 600, 300)
  const photo = await new Promise((done) => canvas.toBlob(done, 'image/jpeg'))
  const chosen = new DataTransfer()
  chosen.items.add(new File([photo], 'me.jpg', { type: 'image/jpeg' }))
  const field = document.querySelector('[data-step="picture.choose"]')
  field.files = chosen.files
  field.dispatchEvent(new Event('change', { bubbles: true }))
})()`

/** An admin hears of a picture once a second person has spoken. */
async function suresh() {
  const { call, circle } = family
  const who = { kind: 'new', name: 'Suresh', callName: 'Suresh', language: 'en-IN' } as const
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who }))
  const theirs = played().local.browser()
  must(await joins(theirs, linkTokenIn(linkUrl ?? ''), { email: 'suresh@example.com', password: 'cricket-1996' }))
  return theirs
}

/** Once the picture has its place, the buttons beneath it stay where they are. */
async function looksAtIt() {
  const { other } = played()
  await other.taps('admin.look')
  await other.sees('admin.evidence')
  await other.tab.run(`Promise.all(
    [...document.querySelectorAll('[data-step="admin.evidence"] img')].map((one) => one.decode().catch(() => null)),
  )`)
}

it('an admin reads whether their answer is about a name or about the picture beside it', async () => {
  const { origin, arjun, other, told } = played()
  const what = { kind: 'person', id: must(await seeProfile(family.call)).id } as const
  await arjun.open(`${origin}/`)
  await arjun.taps('me.open')
  await arjun.sees('picture')
  await arjun.tab.run(CHOOSES)
  await arjun.sees('picture.kept')
  await other.open(`${origin}/circles/${family.circle.id}`)
  await other.taps('circle.person')
  await other.taps('report.person')
  await other.sees('report.kind')
  await other.tab.run(`document.querySelector('[data-step="report.kind"][value="child_sexual"]').click()`)
  expect(await other.says('report.told-at-once')).toContain('One of the two people who look after Anvaya can then look')
  expect(await other.isThere('report.only-an-admin')).toBe(false)
  must(await report(family.paati, what, 'threats'))

  await other.tab.ask('Network.clearBrowserCookies')
  await signsInWith(other, origin, LAKSHMI.email, LAKSHMI.password)
  await other.taps('home.something-waits')
  await other.types('admin.password', LAKSHMI.password)
  await other.taps('admin.enter')
  await other.taps('admin.case')
  expect(await other.says('admin.part')).toBe('Your answer is about the name. A no holds whatever stands beside it.')
  expect(await other.says('admin.yes-opens-all')).toBe('A yes opens all that you see here.')
  await looksAtIt()
  await told('Kamala', 'answers about a name')
  await fitsLargeLetters(other)

  // Two people have spoken now, so both are closed, and each has a case.
  must(await report(await suresh(), what, 'intimate'))
  await other.open(`${origin}/`)
  await other.taps('home.something-waits')
  await other.taps('admin.case')
  expect(await other.says('admin.part')).toBe(
    'Your answer is about the picture. A no holds for this picture and for the name beside it.',
  )
  expect(await other.says('admin.needs-both')).toBe(BOTH)
  expect(await other.isThere('admin.yes-opens-all')).toBe(false)
  await looksAtIt()
  await told('Kamala', 'reads that both need an answer')
  await fitsLargeLetters(other)
  await other.taps('admin.open')
  expect(await other.says('admin.done')).toBe(BOTH)

  await other.open(`${origin}/`)
  await other.taps('home.something-waits')
  await other.taps('admin.case')
  expect(await other.says('admin.yes-opens-all')).toBe('A yes opens all that you see here.')
  expect(await other.isThere('admin.needs-both')).toBe(false)
  await looksAtIt()
  // The answer is saved, and then the list doesn't come.
  await other.tab.ask('Network.enable')
  await other.tab.ask('Network.setBlockedURLs', { urls: ['*/admin/doubts'] })
  await other.taps('admin.open')
  expect(await other.says('admin.done')).toBe('It can be seen now.')
  expect(await other.isThere('admin.records')).toBe(false)
  await told('Kamala', 'reads that it was saved, though the list did not come')
  await fitsLargeLetters(other)
}, 180_000)
