import type { Chapter } from '../support/family-week'
import { goesToTheirChild } from './together'

export const bothParents: Chapter = {
  title: 'Kuttima in the family’s circle',
  phones: ['Arjun', 'Meera', 'Paati'],
  async plays({ phone, tells, timeGoesBy }) {
    const [arjun, meera, paati] = [phone('Arjun'), phone('Meera'), phone('Paati')]
    await timeGoesBy({ until: '2027-01-17T11:00:00+05:30' })
    tells('Paati doesn’t see Kuttima in the family’s circle yet. Arjun says yes.')
    await paati.goesToCircle('Raman family')
    await paati.findsNothingOf('Kuttima')
    await goesToTheirChild(arjun, 'Kuttima')
    await arjun.taps('child.allow', 'Raman family')
    await arjun.sees('child.take-back-yes')
    tells('One yes isn’t enough: Paati still sees nothing. Meera says yes too.')
    // Opened again, because news may take longer to reach an open page than this looks.
    await paati.goesToCircle('Raman family')
    await paati.findsNothingOf('Kuttima')
    await goesToTheirChild(meera, 'Kuttima')
    await meera.taps('child.allow', 'Raman family')
    await meera.sees('child.keep-out', 'Raman family')
    tells('Both parents are in this circle, so nobody else is asked. Now Paati sees her.')
    await paati.sees('circle.child', 'Kuttima')
  },
}
