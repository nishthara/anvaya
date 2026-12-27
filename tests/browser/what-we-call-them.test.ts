import { expect, it } from 'vitest'
import { arjunAndPaati, empties, fitsLargeLetters } from './support/family'
import { setRole } from '../support/circles'
import { must, PAATI_LOGIN } from '../support/people'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('naming')

const face = (name: string) =>
  `[...document.querySelectorAll('[data-step="circle.person"]')].find((one) => one.innerText.includes('${name}'))`

it('Arjun says what he calls Paati, which nobody else in the circle sees, and corrects who Appa is until he has joined', async () => {
  const all = played()
  const { arjun, other, told } = all
  const { circle, paati } = await arjunAndPaati(all)
  const taps = async (name: string) => {
    await expect.poll(() => arjun.tab.run(`${face(name)} !== undefined`), { timeout: 10_000 }).toBe(true)
    await arjun.tab.run(`${face(name)}.click()`)
  }

  await arjun.taps('circle.open')
  await taps('Paati')
  await arjun.taps('circle.call')
  // She has joined, so who she is is hers to say.
  expect(await arjun.isThere('circle.about')).toBe(false)
  expect(await arjun.reads('circle.call-name')).toBe('Paati')
  await empties(arjun, 'circle.call-name')
  await arjun.types('circle.call-name', 'Ammamma')
  await told('Arjun', 'writes what he calls her')
  await fitsLargeLetters(arjun)
  await arjun.taps('circle.call-save')
  await arjun.sees('circle.call-saved')
  await expect.poll(() => arjun.tab.run(`${face('Ammamma')} !== undefined`)).toBe(true)
  expect(await arjun.tab.run(`${face('Paati')} === undefined`)).toBe(true)

  await taps('Appa')
  await arjun.taps('circle.about')
  expect(await arjun.reads('circle.their-name')).toBe('Raman')
  expect(await arjun.reads('circle.their-language')).toBe('ta-IN')
  await empties(arjun, 'circle.their-name')
  await arjun.types('circle.their-name', 'Raman Iyer')
  await told('Arjun', 'corrects who Appa is')
  await fitsLargeLetters(arjun)
  await arjun.taps('circle.about-save')
  await arjun.sees('circle.about-saved')

  await other.taps('circle.open')
  await expect.poll(() => other.tab.run('document.body.innerText'), { timeout: 10_000 }).toContain('Raman Iyer')
  expect(await other.tab.run('document.body.innerText')).not.toContain('Ammamma')
  await other.tab.run(`${face('Raman Iyer')}.click()`)
  await other.sees('circle.call')
  expect(await other.isThere('circle.about')).toBe(false)
  await told('Kamala', 'sees his name, and not what Arjun calls her')
  const { members } = must(await paati('seeCircle', { circleId: circle.id }))
  expect(members.map(({ callName }) => callName)).not.toContain('Ammamma')
}, 120_000)

it('Arjun corrects only the language, and the name that Paati has just corrected stays', async () => {
  const { arjun, origin, local, told } = played()
  const signedIn = async (login: { email: string; password: string }) => {
    const call = local.browser()
    must(await call('signIn', login))
    return call
  }
  const call = await signedIn({ email: 'arjun@example.com', password: 'murukku-1996' })
  const paati = await signedIn(PAATI_LOGIN)
  const [circle] = must(await call('seeCircles', {})).items
  if (!circle) throw new Error('The circle is not here')
  must(await setRole(call, circle, must(await paati('seeProfile', {})).id, 'core'))
  const appa = async () => {
    const { members } = must(await call('seeCircle', { circleId: circle.id }))
    return members.find(({ joined }) => !joined)
  }
  const personId = (await appa())?.id
  if (!personId) throw new Error('Appa is not here')

  await arjun.open(`${origin}/`)
  await arjun.taps('circle.open')
  await expect.poll(() => arjun.tab.run(`${face('Appa')} !== undefined`), { timeout: 10_000 }).toBe(true)
  await arjun.tab.run(`${face('Appa')}.click()`)
  await arjun.taps('circle.about')
  must(await paati('changeMember', { circleId: circle.id, personId, name: 'Raman Subramaniam' }))
  await arjun.tab.run(`(() => {
    const list = document.querySelector('[data-step="circle.their-language"]')
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(list, 'en-IN')
    list.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await arjun.taps('circle.about-save')
  await arjun.sees('circle.about-saved')
  await told('Arjun', 'has corrected only the language')
  await expect.poll(async () => (await appa())?.name, { timeout: 10_000 }).toBe('Raman Subramaniam')
  expect((await appa())?.language).toBe('en-IN')
}, 60_000)

it('Arjun reads since when AI may write down what he says', async () => {
  const { arjun } = played()
  await arjun.open(`${played().origin}/`)
  await arjun.taps('me.open')
  await arjun.sees('me.ai-yes')
  expect(await arjun.isThere('me.ai-since')).toBe(false)
  await arjun.taps('me.ai-yes')
  await expect.poll(() => arjun.isThere('me.ai-since'), { timeout: 10_000 }).toBe(true)
  const today = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long' }).format(new Date())
  expect(await arjun.says('me.ai-since')).toBe(`You said yes on: ${today}`)
  await arjun.taps('me.ai-no')
  await arjun.taps('me.ai-yes-no')
  await expect.poll(() => arjun.says('me.ai-since'), { timeout: 10_000 }).toBe(`You said no on: ${today}`)

  // And he likes to read in another language.
  await arjun.sees('me.language')
  await arjun.tab.run(`(() => {
    const field = document.querySelector('[data-step="me.language"]')
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(field, 'hi-IN')
    field.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await arjun.taps('me.save')
  await expect.poll(() => arjun.says('me.saved'), { timeout: 10_000 }).toBe('Saved.')
  expect(await arjun.reads('me.language')).toBe('hi-IN')
}, 60_000)
