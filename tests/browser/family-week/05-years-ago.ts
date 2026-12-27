import type { FamilyPhone } from '../support/family-phone'
import type { Chapter } from '../support/family-week'
import { goesToTheirTime } from './together'

const TITLE = 'The day we married'

export const yearsAgo: Chapter = {
  title: 'June 1974',
  phones: ['Paati', 'Arjun'],
  async plays({ phone, tells, timeGoesBy }) {
    const [paati, arjun] = [phone('Paati'), phone('Arjun')]
    await timeGoesBy({ until: '2027-01-06T16:00:00+05:30' })
    await arjun.goesToCircle('Raman family')
    tells('Paati keeps a memory. The year is enough, and she still knows the month.')
    await goesToTheirTime(paati)
    await paati.taps('memory.open')
    await paati.types('memory.title', TITLE)
    await paati.types('memory.words', 'It rained so hard that the band played under our neighbours’ roof.')
    await paati.types('memory.year', '1974')
    await paati.picks('memory.month', '6')
    await paati.taps('memory.keep')
    tells('So far she has it alone. Then she shares it with the family, once she has read who will see it.')
    await paati.taps('thing.circle', 'Raman family')
    await paati.sees('calm.warning', 'Arjun')
    await arjun.goesToCircle('Raman family')
    await arjun.findsNothingOf(TITLE)
    await paati.taps('calm.share')
    await timeGoesBy({ minutes: 11 })
    tells('Arjun looks for 1974, and finds it.')
    await arjun.sees('circle.card', TITLE)
    await finds(arjun, '1974')
    await arjun.findsNothingOf('What trouble')
    await arjun.taps('circle.card', TITLE)
    await arjun.finds('It rained so hard')
    tells('Later she remembers who the neighbours were, and adds it. The page says so to Arjun.')
    await goesToTheirTime(paati)
    await finds(paati, '1974')
    await paati.taps('circle.card', TITLE)
    await paati.taps('thing.change')
    await paati.sees('memory.who', 'Raman family')
    await paati.types('memory.words', ' They were the Iyers.')
    await paati.taps('memory.save')
    await paati.finds('They were the Iyers')
    await arjun.taps('thing.show-it')
    await arjun.finds('They were the Iyers')
    await arjun.finds('Changed since')
  },
}

async function finds(one: FamilyPhone, year: string): Promise<void> {
  await one.taps('timeline.find')
  await one.types('timeline.year', year)
  await one.taps('timeline.go')
  await one.sees('timeline.found', year)
  await one.sees('circle.card', TITLE)
}
