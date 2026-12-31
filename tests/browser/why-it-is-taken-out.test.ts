import { beforeAll, expect, it } from 'vitest'
import { allowChild, BUJJI } from '../support/parents'
import { must } from '../support/people'
import { sendReply, under } from '../support/replies'
import { writes } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

/** SPEC 30.14 and 30.15. Whoever takes something out can say why, on that page and nowhere else. */
const played = playsWithTwoPhones('why')
let family: Awaited<ReturnType<typeof arjunAndPaati>>
beforeAll(async () => {
  family = await arjunAndPaati(played())
  const { id: personId } = must(await family.paati('seeProfile', {}))
  must(await family.call('changeMember', { circleId: family.circle.id, personId, role: 'core' }))
  const child = must(await family.paati('createChild', { circleId: family.circle.id, ...BUJJI } as never))
  must(await allowChild(family.paati, (child as { id: string }).id, family.circle))
  const { tab } = played().other
  await tab.ask('Page.enable')
  await tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: LISTENS })
}, 90_000)

const REASONS = ['child', 'unsafe', 'uncomfortable', 'rather_not', 'not_said'] as const
const chooses = (why: string) => `document.querySelector('[data-step="taking.why"][value="${why}"]').click()`
const pressed = `[...document.querySelectorAll('[data-step="taking.why"][aria-pressed="true"]')].map(({ value }) => value).join()`
const offered = `[...document.querySelectorAll('[data-step="taking.why"]')].map(({ value }) => value).join()`

/** Writes down every request that changes something, all of it, from before the page has loaded. */
const LISTENS = `(() => {
  const real = window.fetch
  window.sent = []
  window.fetch = async (...asked) => {
    const it = new Request(...asked)
    if (it.method !== 'GET') window.sent.push([it.method, it.url, await it.clone().text(), JSON.stringify([...it.headers])].join(' '))
    return real(...asked)
  }
})()`
/** The address of everything that the page has asked for, in whatever way. */
const ASKED = `performance.getEntriesByType('resource').map(({ name }) => name).join(' ')`
const NAMES_ONE = new RegExp(`[=/](${REASONS.join('|')})(?![a-z])`, 'u')
const KEPT = `JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }, document.cookie])`

/** All that her page has sent since it was opened. Whatever it asked for, no address has a reason in it. */
async function sentBy({ tab }: ReturnType<typeof played>['other']): Promise<string> {
  expect(await tab.run(ASKED)).not.toMatch(NAMES_ONE)
  return String(await tab.run('window.sent.join()')).replaceAll(/[0-9a-f-]{36}/gu, 'id')
}

it('Paati says why or doesn’t, and what is sent is the same', async () => {
  const { origin, arjun, other: paati, told } = played()
  const { call, circle } = family
  const sent = new Set<string>()
  const read = new Set<string>()
  for (const why of [null, 'child', 'unsafe', 'uncomfortable', 'rather_not'] as const) {
    const id = await writes(call, `Which bus she takes to school, ${String(why)}`, [circle])
    await paati.open(`${origin}/posts/${id}?in=${circle.id}`)
    expect(await paati.says('taking.child')).toBe('Not right for my child')
    await paati.taps('taking.child')
    const page = await paati.says('taking.sure')
    expect(page).toContain('Do you want to say why?')
    expect(page).toContain('Not who or why, and nothing about a child.')
    expect(page).toContain('If it is harmful, please report it too.')
    expect([await paati.tab.run(offered), await paati.tab.run(pressed)]).toEqual([REASONS.join(), ''])
    if (why === null) await fitsLargeLetters(paati)
    const before = await paati.tab.run(KEPT)
    if (why !== null) await paati.tab.run(chooses(why))
    await expect.poll(() => paati.tab.run(pressed)).toBe(why ?? '')
    if (why === 'unsafe') await told('Kamala', 'says why, on that page only')
    await paati.taps('taking.yes')
    await paati.sees('taking.done')
    expect(await paati.tab.run(KEPT)).toBe(before)
    sent.add(await sentBy(paati))
    expect([why, await paati.isThere('report.open')]).toEqual([why, why === 'unsafe'])
    await arjun.open(`${origin}/posts/${id}`)
    read.add(await arjun.says('out.line'))
  }
  expect([sent.size, read.size]).toEqual([1, 1])
  expect([...sent][0]).toMatch(/,POST \S+\/removals \{"what":\{"kind":"post","id":"id"\}\} /u)
}, 180_000)

it('after "It feels unsafe" she can report it as well, and nothing is reported before that', async () => {
  const { origin, other: paati, told } = played()
  const { call, paati: paatis, circle } = family
  const id = await writes(call, 'Come to the old well alone', [circle])
  await paati.open(`${origin}/posts/${id}?in=${circle.id}`)
  // She runs the circle too. Then nothing on the page is about a child.
  await paati.taps('taking.runs')
  expect(await paati.tab.run(offered)).toBe(REASONS.slice(1).join())
  const page = await paati.says('taking.sure')
  expect(page).toContain('Not who or why.')
  expect(page).not.toMatch(/child/u)
  await paati.tab.run(chooses('unsafe'))
  await paati.taps('taking.yes')
  await paati.sees('taking.done')
  await told('Kamala', 'can report it as well')
  await fitsLargeLetters(paati)
  expect(must(await paatis('seeReports', {})).items).toEqual([])
  await paati.taps('report.open')
  await paati.sees('report.kind')
  expect(
    await paati.tab.run(`document.querySelectorAll('[data-step="report.kind"][aria-pressed="true"]').length`),
  ).toBe(0)
  expect(await paati.tab.run('location.search')).toBe(`?post=${id}`)
  await paati.tab.run(`document.querySelector('[data-step="report.kind"][value="threats"]').click()`)
  await paati.taps('report.send')
  await paati.sees('report.done')
  expect(must(await paatis('seeReports', {})).items).toHaveLength(1)
}, 120_000)

it('the same goes for a reply, right where it stood', async () => {
  const { origin, other: paati, told } = played()
  const { call, circle } = family
  const id = await writes(call, 'The garden', [circle])
  const sent = new Set<string>()
  for (const why of ['uncomfortable', 'not_said', 'unsafe']) {
    const { id: said } = must(await sendReply(call, circle, under('post', id), { text: `She climbs alone, ${why}` }))
    await paati.open(`${origin}/posts/${id}?in=${circle.id}`)
    await paati.taps('replies.more')
    // The first one is the post's own.
    const inReply = '[data-step="replies.one"]:last-child'
    await expect
      .poll(() => paati.tab.run(`!!document.querySelector('${inReply} [data-step="taking.runs"]')`))
      .toBe(true)
    await paati.tab.run(`document.querySelector('${inReply} [data-step="taking.runs"]').click()`)
    await paati.sees('taking.why')
    await paati.tab.run(chooses(why))
    await paati.taps('taking.yes')
    await paati.sees('replies.gone')
    const link = `document.querySelector('.replies [data-step="report.open"]')?.getAttribute('href') ?? null`
    expect([why, await paati.tab.run(link)]).toEqual([why, why === 'unsafe' ? `/report?post=${said}` : null])
    sent.add(await sentBy(paati))
  }
  expect(sent.size).toBe(1)
  expect([...sent][0]).toMatch(/,DELETE \S+\/posts\/id /u)
  await told('Kamala', 'can report a reply as well')
}, 120_000)
