import type { Chapter } from '../support/family-week'
import { goesToTheirTime, talks } from './together'

export const JOURNAL = 'She fell asleep on my arm tonight, for the first time.'

export const hisJournal: Chapter = {
  title: 'His journal, only for him',
  phones: ['Arjun', 'Meera'],
  async plays({ phone, tells, timeGoesBy }) {
    const [arjun, meera] = [phone('Arjun'), phone('Meera')]
    await timeGoesBy({ until: '2027-01-04T22:40:00+05:30' })
    await meera.goesHome()
    tells('Late in the evening, Arjun says something about Kuttima. It is only for him.')
    await goesToTheirTime(arjun)
    await arjun.taps('post.open-only-me')
    await arjun.taps('post.way-say')
    await talks(arjun, 'post')
    await arjun.taps('post.way-write')
    await arjun.types('post.words', JOURNAL)
    await arjun.taps('post.child', 'Kuttima')
    await arjun.sees('post.for-me')
    await arjun.taps('post.send')
    await arjun.sees('post.done')
    tells('It is in his own time. On Meera’s phone there is nothing.')
    await arjun.taps('post.back')
    await arjun.sees('circle.card', 'fell asleep')
    await arjun.sees('timeline.who', 'Only you')
    await meera.findsNothingOf('fell asleep')
    await goesToTheirTime(meera)
    await meera.sees('timeline.find')
    await meera.findsNothingOf('fell asleep')
    await meera.goesToCircle('The three of us')
    await meera.findsNothingOf('fell asleep')
  },
}
