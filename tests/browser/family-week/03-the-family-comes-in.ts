import type { Chapter } from '../support/family-week'
import { ARJUN } from './pictures'
import { comesIn, emailOf, invites, startsAnotherCircle } from './together'

export const theFamilyComesIn: Chapter = {
  title: 'The family comes in',
  phones: ['Arjun', 'Paati', 'Suresh'],
  async plays({ phone, tells, timeGoesBy, linkFor }) {
    const [arjun, paati, suresh, meera] = [phone('Arjun'), phone('Paati'), phone('Suresh'), phone('Meera')]
    await timeGoesBy({ until: '2027-01-05T10:00:00+05:30' })
    tells('Arjun starts a second circle, for the whole family.')
    await startsAnotherCircle(arjun, 'Raman family')
    tells('Paati gets an email from Anvaya.')
    await arjun.taps('invite.open')
    await arjun.types('invite.name', 'Paati')
    await arjun.types('invite.email', emailOf(paati))
    await arjun.taps('invite.go')
    await arjun.sees('invite.emailed')
    await comesIn(paati, await linkFor(emailOf(paati)))
    tells('Paati likes to read Tamil, and chooses it at once. The Tamil words were translated by AI.')
    await paati.taps('language.open')
    await paati.taps('language.choose', 'தமிழ்')
    await paati.sees('language.open', 'தமிழ்')
    await paati.taps('language.open')
    tells('Suresh and Meera get a private link that Arjun passes on himself.')
    await arjun.taps('invite.another')
    await comesIn(suresh, await invites(arjun, 'Suresh'))
    await arjun.taps('invite.another')
    await comesIn(meera, await invites(arjun, 'Meera'))
    tells('Now he has two circles. What is in one, the other never sees.')
    await arjun.goesHome()
    await arjun.sees('circle.open', 'The three of us')
    await arjun.sees('circle.open', 'Raman family')
    await arjun.goesToCircle('Raman family')
    await arjun.finds('Suresh')
    await arjun.findsNothingOf('first tea')
    tells('He puts a picture beside his name, so that everybody knows him at once.')
    await arjun.goesHome()
    await arjun.taps('me.open')
    await arjun.choosesPicture('picture.choose', ARJUN)
    await arjun.sees('picture.kept')
    await paati.goesToCircle('Raman family')
    await paati.sees('face.picture')
    await paati.findsNothingOf('first tea')
  },
}
