import { expect, it } from 'vitest'
import { addMember } from '../support/circles'
import { createMemory } from '../support/memories'
import { must } from '../support/people'
import { createPost } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('when-and-for-whom')
const SOON = { timeout: 20_000 }

it('Arjun sees only what nobody else sees, and shares with two circles at an hour of a day', async () => {
  const play = played()
  const { arjun, other: paati, told, origin } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const cousins = must(await call('startCircle', { name: 'Cousins' }))
  must(await addMember(call, cousins, { name: 'Suresh', callName: 'Suresh', language: 'en-IN' }))
  must(await createPost(call, { circleIds: [circle.id], text: 'Mangoes for everybody' }))
  must(await createPost(call, { circleIds: [], text: 'A hard day' }))
  must(await createMemory(call, { circleIds: [], title: 'Her first word' }))
  const words = () => arjun.tab.run('document.body.innerText')
  const where = () => arjun.tab.run('location.pathname')
  const goesBack = async () => {
    // While a page loads, it has only its title.
    await expect
      .poll(() => arjun.tab.run(`document.querySelector('.top a[aria-label="Back"]') !== null`), SOON)
      .toBe(true)
    await arjun.tab.run(`document.querySelector('.top a[aria-label="Back"]').click()`)
  }

  await arjun.taps('me.open')
  await arjun.taps('timeline.open')
  await arjun.taps('timeline.only-mine')
  await arjun.sees('circle.card')
  expect(await words()).toContain('A hard day')
  expect(await words()).toContain('Her first word')
  expect(await words()).not.toContain('Mangoes')
  await told('Arjun', 'sees only what nobody else sees')
  await fitsLargeLetters(arjun)
  await arjun.taps('circle.card')
  await expect.poll(where).toMatch(/^\/(?:memories|posts)\//u)
  await arjun.sees('thing.circle')
  await goesBack()
  await expect.poll(where).toBe('/me/only-mine')
  await goesBack()
  await expect.poll(where).toBe('/me/timeline')

  // From home, with two circles to choose from.
  await arjun.open(`${origin}/`)
  await arjun.taps('home.share')
  await arjun.sees('post.circle')
  const press = (name: string) =>
    arjun.tab.run(
      `[...document.querySelectorAll('[data-step="post.circle"]')].find((one) => one.innerText === ${JSON.stringify(name)}).click()`,
    )
  const chosen = () =>
    arjun.tab.run(
      `[...document.querySelectorAll('[data-step="post.circle"][aria-pressed="true"]')].map((one) => one.innerText)`,
    )
  if (((await chosen()) as string[]).length === 0) await press(circle.name)
  await press('Cousins')
  await expect.poll(chosen).toHaveLength(2)
  await arjun.taps('post.way-write')
  await arjun.types('post.words', 'See you at the wedding')
  await arjun.taps('post.when-day')
  expect(await arjun.reads('post.hour')).toBe('9')
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
  await arjun.tab.run(`(() => {
    const [day, hour] = ['day', 'hour'].map((step) => document.querySelector('[data-step="post.' + step + '"]'))
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(day, '${day}')
    day.dispatchEvent(new Event('input', { bubbles: true }))
    const list = hour.matches('select') ? hour : hour.querySelector('select')
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(list, '18')
    list.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await expect.poll(() => arjun.reads('post.hour')).toBe('18')
  await told('Arjun', 'chooses six in the evening')
  await fitsLargeLetters(arjun)
  await arjun.taps('post.send')
  if (await arjun.isThere('post.agree')) await arjun.taps('post.agree')
  await arjun.sees('post.done')
  const at = await arjun.tab.run(`new Date('${day}T18:00').toISOString()`)
  const sent = must(await call('seeLetters', {})).items
  expect(sent).toHaveLength(2)
  expect(JSON.stringify(sent)).toContain(String(at).slice(0, 16))
  expect(JSON.stringify(must(await paatiCall('seeLetters', {})))).not.toContain('wedding')
  expect(must(await call('seeCircle', { circleId: cousins.id })).name).toBe('Cousins')
  await paati.sees('home.ask')
}, 180_000)

it('Arjun adds somebody to ask, and Paati reads his letter in her language', async () => {
  const { arjun, other: paati, told, origin, local } = played()
  const call = local.browser()
  must(await call('signIn', { email: 'arjun@example.com', password: 'murukku-1996' }))
  const [circle] = must(await call('seeCircles', {})).items.filter(({ members }) => members.length > 1)
  if (!circle) throw new Error('The circle is not here')

  await arjun.open(`${origin}/`)
  await arjun.taps('home.ask')
  await arjun.taps('ask.add')
  await arjun.types('ask.add-name', 'Chithi')
  await arjun.taps('ask.add-go')
  await expect.poll(() => arjun.tab.run('document.body.innerText'), SOON).toContain('Chithi')
  await arjun.sees('ask.who')
  await told('Arjun', 'can ask somebody new')

  const kamala = circle.members.find(({ joined, role }) => joined && role !== 'core')
  must(
    await call('sendLetter', {
      ...{ circleId: circle.id, to: { personId: kamala?.id ?? '', name: kamala?.callName ?? kamala?.name ?? '' } },
      ...{ text: 'The mango tree has its first fruit', sendAs: 'now', mediaIds: [], sendId: crypto.randomUUID() },
    } as never),
  )
  await paati.open(`${origin}/`)
  await paati.taps('me.open')
  await paati.taps('timeline.open')
  await expect.poll(() => paati.tab.run('document.body.innerText'), SOON).toContain('mango tree')
  await paati.taps('circle.card')
  await paati.taps('thing.translate')
  await expect.poll(() => paati.isThere('thing.translate'), SOON).toBe(false)
  await told('Kamala', 'reads it in her language')
}, 180_000)
