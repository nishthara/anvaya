import { beforeAll, expect, it } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { newPerson } from '../support/circles'
import { asks, says } from '../support/gatherings'
import { accepts } from '../support/invitations'
import { must } from '../support/people'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

/** Every question about circles after the page itself is answered only at `letGo()`, as on a slow phone. */
const HELD_BACK = `(() => {
  const real = window.fetch
  const until = new Promise((letGo) => { window.letGo = letGo })
  window.fetch = async (...what) => {
    const url = what[0] instanceof Request ? what[0].url : String(what[0])
    if (/\\/circles(\\?|$)|\\/children|hidden-stories/.test(url)) await until
    return real(...what)
  }
})()`
const TOP = `document.querySelector('[data-step="gathering.add-side"]').getBoundingClientRect().top + window.scrollY`

const played = playsWithTwoPhones('story-out')
let family: Awaited<ReturnType<typeof arjunAndPaati>>
let meera: Awaited<ReturnType<typeof newPerson>>
beforeAll(async () => {
  family = await arjunAndPaati(played())
  meera = await newPerson(played().local, 'Meera')
  const who = { kind: 'new' as const, name: 'Meera', callName: 'Meera', language: 'en-IN' as const }
  const { linkUrl } = must(await family.call('invite', { circleId: family.circle.id, who }))
  must(await accepts(meera.call, linkTokenIn(linkUrl ?? '')))
}, 90_000)

it('Arjun hides a story, Paati reads whom to contact, and he shows it again', async () => {
  const { origin, arjun, other: paati, told } = played()
  const { paati: hers, circle } = family
  const { id } = must(await hers('seeProfile', {}))
  const { thread } = must(await asks(meera.call, circle, { id }, 'Which bus did you take to school?'))
  const { id: turnId } = await says(hers, thread.id, 'The number 12, and it was always late.')
  must(await meera.call('confirmSpeaker', { turnId }))

  const all = () => paati.tab.run('document.body.innerText')
  await paati.open(`${origin}/threads/${thread.id}`)
  await expect.poll(all, { timeout: 10_000 }).toContain('number 12')
  expect(await all()).toContain('Everybody in the circle can hear this story.')
  expect(await paati.isThere('taking.runs')).toBe(false)
  expect(await paati.isThere('story.hidden')).toBe(false)

  await arjun.open(`${origin}/circles/${circle.id}`)
  await arjun.taps('circle.card')
  await arjun.sees('taking.runs')
  expect(await arjun.isThere('taking.child')).toBe(false)
  await arjun.taps('taking.runs')
  const said = await arjun.says('taking.sure')
  expect(said).toContain('Paati keeps it, and reads that it is hidden here and whom to contact. Not who hid it.')
  expect(said).toContain('Everybody who runs this circle can show it here again.')
  await told('Arjun', 'reads what hiding does')
  await fitsLargeLetters(arjun)
  await arjun.taps('taking.no')
  await arjun.sees('taking.runs')
  must(await meera.call('seeThread', { threadId: thread.id }))
  await arjun.taps('taking.runs')
  await arjun.taps('taking.yes')
  await arjun.sees('taking.done')
  await told('Arjun', 'has hidden it')

  // Paati's page is open all the while.
  await paati.sees('story.hidden')
  const read = await paati.says('story.hidden')
  expect(read).toContain(`This story is hidden in ${circle.name}. You did nothing wrong, and it stays yours.`)
  expect(read).toMatch(/To have it back there, contact .*Arjun, who looks after this circle\./u)
  expect(await all()).toContain('number 12')
  expect(await all()).not.toContain('Everybody in the circle can hear')
  expect(await paati.isThere('story.contact')).toBe(true)
  await told('Kamala', 'reads whom to contact')
  await fitsLargeLetters(paati)

  await arjun.open(`${origin}/circles/${circle.id}/care`)
  await arjun.sees('hidden.story')
  const listed = await arjun.says('hidden.story')
  expect(listed).toContain('A story from Paati')
  expect(listed).not.toMatch(/number 12|bus/u)
  await told('Arjun', 'finds it where the circle is looked after')
  await fitsLargeLetters(arjun)
  await arjun.taps('hidden.show')
  await arjun.sees('hidden.back')
  must(await meera.call('seeThread', { threadId: thread.id }))
  await expect.poll(all, { timeout: 15_000 }).toContain('Everybody in the circle can hear this story.')
  expect(await paati.isThere('story.hidden')).toBe(false)
}, 120_000)

it('"Add your side" never moves under Arjun’s finger, however late the rest of the page comes in', async () => {
  const { origin, arjun } = played()
  const { paati: hers, circle } = family
  const { id } = must(await hers('seeProfile', {}))
  const { thread } = must(await asks(meera.call, circle, { id }, 'Who took you to school?'))
  const { id: turnId } = await says(hers, thread.id, 'My sister, on her bicycle.')
  must(await meera.call('confirmSpeaker', { turnId }))

  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: HELD_BACK })
  await arjun.open(`${origin}/threads/${thread.id}`)
  await arjun.sees('gathering.add-side')
  const before = await arjun.tab.run(TOP)
  expect(await arjun.isThere('taking.runs')).toBe(true)
  await arjun.tab.run('window.letGo()')
  await new Promise((done) => setTimeout(done, 1000))
  expect(await arjun.tab.run(TOP)).toBe(before)
  await arjun.taps('gathering.add-side')
  await arjun.sees('side.record')
}, 60_000)
