import type { Chapter } from '../support/family-week'
import { goesToTheirChild } from './together'

export const theCousins: Chapter = {
  title: 'Kuttima and the cousins',
  phones: ['Arjun', 'Suresh', 'Nila'],
  async plays({ phone, tells, timeGoesBy }) {
    const [arjun, suresh, nila, meera] = [phone('Arjun'), phone('Suresh'), phone('Nila'), phone('Meera')]
    await timeGoesBy({ until: '2027-01-19T18:00:00+05:30' })
    tells('Arjun wants the cousins to see Kuttima, and Meera agrees. She isn’t in that circle.')
    await nila.goesToCircle('Cousins')
    await goesToTheirChild(arjun, 'Kuttima')
    await arjun.taps('child.allow', 'Cousins')
    await arjun.sees('child.take-back-yes')
    await goesToTheirChild(meera, 'Kuttima')
    await meera.taps('child.allow', 'Cousins')
    tells('Only one of her parents is there, so somebody else says whose child she is. Arjun asks Suresh.')
    await arjun.taps('whose.who', 'Suresh')
    await arjun.taps('whose.yes-ask')
    await arjun.sees('whose.asked')
    await nila.goesToCircle('Cousins')
    await nila.findsNothingOf('Kuttima')
    tells('Suresh says yes. Now Nila sees her too.')
    await suresh.goesHome()
    await suresh.taps('whose.yes')
    await suresh.sees('whose.thanks')
    await nila.sees('circle.child', 'Kuttima')
  },
}
