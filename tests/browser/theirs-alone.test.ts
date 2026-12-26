import { expect, it } from 'vitest'
import { PAATI_LOGIN } from '../support/people'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('theirs-alone')

const signsInBeside = `fetch('/api/v1/sessions', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: ${JSON.stringify(JSON.stringify(PAATI_LOGIN))},
}).then(({ status }) => status)`
/** Null while the page is loading. */
const TYPED = `(() => {
  const [title, words] = ['title', 'words'].map((name) => document.querySelector('[data-step="memory.' + name + '"]'))
  const valueOf = (one) => (one.matches('input, textarea') ? one : one.querySelector('input, textarea')).value
  return title && words ? [valueOf(title), valueOf(words)] : null
})()`
const NAME = `(document.querySelector('[data-step="child.name"]') ?? { value: 'nothing yet' }).value`
const COMES_BACK = `document.dispatchEvent(new Event('visibilitychange')); 0`

it('What Arjun began to write is gone when Paati signs in on his phone, and is there when he does', async () => {
  const { origin, arjun, told, ...rest } = played()
  await arjunAndPaati({ origin, arjun, told, ...rest })
  const begins = async () => {
    await arjun.open(`${origin}/me/memory`)
    await arjun.types('memory.title', 'Only for me')
    await arjun.types('memory.words', 'Nobody has read this.')
    // As when his session has ended meanwhile.
    await arjun.tab.ask('Network.clearBrowserCookies')
    await arjun.taps('memory.keep')
    await arjun.sees('sign-in.email')
  }
  const signsIn = async (email: string, password: string) => {
    await arjun.types('sign-in.email', email)
    await arjun.types('sign-in.password', password)
    await arjun.taps('sign-in.go')
  }

  await begins()
  await signsIn(PAATI_LOGIN.email, PAATI_LOGIN.password)
  await expect.poll(() => arjun.tab.run(TYPED), { timeout: 15_000 }).toEqual(['', ''])
  await told('Arjun', 'gives the phone to Paati and she finds an empty page')

  await arjun.tab.ask('Network.clearBrowserCookies')
  await arjun.open(`${origin}/`)
  await signsIn('arjun@example.com', 'murukku-1996')
  await arjun.sees('home.ask')
  await begins()
  await signsIn('arjun@example.com', 'murukku-1996')
  // It goes by itself, as he wanted. A design may write its title in capitals.
  const saved = `location.pathname.startsWith('/memories/') ? document.body.innerText : ''`
  await expect.poll(() => arjun.tab.run(saved), { timeout: 15_000 }).toContain('Nobody has read this.')
}, 180_000)

it('What Arjun typed into a form is gone when Paati has signed in beside it', async () => {
  const { origin, arjun, told } = played()
  await arjun.open(`${origin}/children`)
  await arjun.taps('children.new')
  await arjun.types('child.name', 'Kuttima')
  expect(await arjun.tab.run(signsInBeside)).toBe(200)
  await arjun.tab.run(COMES_BACK)
  await expect.poll(() => arjun.tab.run(NAME)).not.toBe('Kuttima')
  await told('Arjun', 'has the empty page of Paati')
}, 60_000)
