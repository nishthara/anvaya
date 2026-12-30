import { beforeAll, expect, it } from 'vitest'
import { writes } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters, signsInWith } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const LAKSHMI = { name: 'Lakshmi', email: 'lakshmi@example.com', password: 'jasmine-1996', language: 'en-IN' } as const
const played = playsWithTwoPhones('serious-report', { admin: LAKSHMI })
let family: Awaited<ReturnType<typeof arjunAndPaati>>
beforeAll(async () => {
  family = await arjunAndPaati(played())
}, 90_000)

const ALL = 'document.body.innerText'
const chooses = (kind: string) => `document.querySelector('[data-step="report.kind"][value="${kind}"]').click()`

it('Paati reports a threat and a worry, an admin sees one quiet line, and leaves one open', async () => {
  const { origin, arjun, other, told } = played()
  const worry = await writes(family.call, 'Nothing is worth it any more', [family.circle])
  const threat = await writes(family.call, 'You will be sorry for this', [family.circle])

  await other.open(`${origin}/posts/${worry}`)
  await other.taps('report.open')
  await other.sees('report.kind')
  await other.tab.run(chooses('other'))
  expect(await other.isThere('report.told-at-once')).toBe(false)
  await other.tab.run(chooses('self_harm'))
  expect(await other.says('report.told-at-once')).toContain('Nobody watches day and night')
  expect(await other.isThere('report.in-danger')).toBe(false)
  expect(await other.tab.run(ALL)).toContain('14416')
  await told('Kamala', 'is worried about somebody')
  await fitsLargeLetters(other)
  await other.taps('report.send')
  expect(await other.says('report.done')).toContain("don't wait for us")
  expect(await other.tab.run(ALL)).toContain('14416')
  await told('Kamala', 'still sees whom to call')
  await fitsLargeLetters(other)

  await other.open(`${origin}/posts/${threat}`)
  await other.taps('report.open')
  await other.sees('report.kind')
  await other.tab.run(chooses('threats'))
  expect(await other.says('report.in-danger')).toContain('112')
  await told('Kamala', 'is about to report a threat')
  await fitsLargeLetters(other)
  await other.taps('report.send')
  expect(await other.says('report.done')).toContain('Others may still see it')
  await other.open(`${origin}/`)
  await other.sees('home.ask')
  expect(await other.isThere('home.something-waits')).toBe(false)

  await other.tab.ask('Network.clearBrowserCookies')
  await signsInWith(other, origin, LAKSHMI.email, LAKSHMI.password)
  await other.open(`${origin}/`)
  expect(await other.says('home.something-waits')).toBe('Something waits for you to look at.')
  await told('Kamala', 'finds one quiet line on home')
  await fitsLargeLetters(other)
  await other.taps('home.something-waits')
  await other.types('admin.password', LAKSHMI.password)
  await other.taps('admin.enter')

  // The last one first.
  await other.taps('admin.case')
  expect(await other.says('admin.others')).toContain('Others can still see it')
  expect(await other.tab.run(ALL)).not.toMatch(/sorry|Arjun/)
  expect(await other.isThere('admin.closed')).toBe(false)
  expect(await other.isThere('admin.whose')).toBe(false)
  await told('Kamala', 'opens the threat, and nothing of it is in sight')
  await other.taps('admin.look')
  expect(await other.says('admin.evidence')).toContain('You will be sorry')
  expect(await other.says('admin.open')).toBe('Leave it open')
  expect(await other.says('admin.closed')).toBe('Close it for everybody')
  await other.sees('admin.close-account')
  await told('Kamala', 'has looked at the threat')
  await fitsLargeLetters(other)
  await other.taps('admin.open')
  expect(await other.says('admin.done')).toContain('It stays open')
  await arjun.open(`${origin}/posts/${threat}`)
  await arjun.sees('thing.words')
  expect(await arjun.isThere('dispute.open')).toBe(false)

  await other.taps('admin.case')
  await other.taps('admin.look')
  await other.sees('admin.evidence')
  expect(await other.isThere('admin.close-account')).toBe(false)
  expect(await other.isThere('admin.close-circle')).toBe(false)
  await told('Kamala', 'can close no account over a worry')
  await other.taps('admin.closed')
  expect(await other.says('admin.done')).toContain('It is closed for everybody now')
  await other.open(`${origin}/`)
  await other.sees('home.ask')
  expect(await other.isThere('home.something-waits')).toBe(false)
}, 180_000)
