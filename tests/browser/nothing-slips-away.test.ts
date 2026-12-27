import { expect, it } from 'vitest'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('slips')

/**
 * A phone that can use a passkey, and takes a moment to say so. In every frame it writes down where each thing to tap
 * can be seen. `note` does it at once, because a button is there a moment before the next frame.
 */
const WATCHES = `
  window.places = {}
  const wait = () => new Promise((resolve) => setTimeout(() => resolve(true), 900))
  PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = wait
  window.note = () => {
    for (const one of document.querySelectorAll('[data-step]')) {
      if (!one.checkVisibility({ visibilityProperty: true })) continue
      const places = (window.places[one.dataset.step] ??= [])
      const top = Math.round(one.getBoundingClientRect().top + window.scrollY)
      if (!places.includes(top)) places.push(top)
    }
    return window.places
  }
  const look = () => {
    window.note()
    requestAnimationFrame(look)
  }
  look()`
const TAPPED = ['sign-in.go', 'sign-in.with-passkey', 'sign-in.forgotten', 'come-back.open', 'sign-up.open']

it.each(['/', '/me'])(
  'Nothing that Arjun can tap slips away from under his finger where he signs in: %s',
  async (path) => {
    const { origin, arjun } = played()
    await arjun.tab.ask('Page.enable')
    await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: WATCHES })
    await arjun.tab.ask('Network.enable')
    const slow = { offline: false, latency: 400, downloadThroughput: -1, uploadThroughput: -1 }
    await arjun.tab.ask('Network.emulateNetworkConditions', slow)

    await arjun.open(origin + path)
    for (const step of TAPPED) await arjun.sees(step)
    const places = (await arjun.tab.run('window.note()')) as Record<string, number[]>
    for (const step of TAPPED) expect(places[step], step).toHaveLength(1)
  },
  60_000,
)
