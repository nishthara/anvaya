import type { Chapter } from '../support/family-week'
import { goesToJustMe } from './together'

export const onePageShared: Chapter = {
  title: 'One page of his journal',
  phones: ['Arjun', 'Meera'],
  async plays({ phone, tells, timeGoesBy }) {
    const [arjun, meera] = [phone('Arjun'), phone('Meera')]
    await timeGoesBy({ until: '2027-01-15T20:00:00+05:30' })
    await meera.goesToCircle('The three of us')
    tells('Days later, Arjun reads what he said that night, and wants Meera to have it.')
    await goesToJustMe(arjun)
    await arjun.taps('circle.card', 'fell asleep')
    await arjun.taps('thing.circle', 'The three of us')
    tells('First he reads who will see it.')
    await arjun.sees('calm.warning', 'Meera')
    await arjun.sees('calm.warning', 'It stays in Just me too')
    await arjun.taps('calm.share')
    tells('For ten minutes he could still stop it.')
    await arjun.sees('calm.stop')
    await meera.goesToCircle('The three of us')
    await meera.findsNothingOf('fell asleep')
    await timeGoesBy({ minutes: 11 })
    await arjun.losesSightOf('Opens at')
    tells('Now Meera has it too, and the rest of his journal stays his.')
    await meera.taps('circle.card', 'fell asleep')
    await meera.finds('for the first time')
    tells('It stays in his Just me. Meera adds it to hers, and Arjun is told nothing of it.')
    await goesToJustMe(arjun)
    await arjun.sees('circle.card', 'fell asleep')
    await arjun.sees('just-me.from', 'The three of us')
    await meera.taps('just-me.add')
    await meera.sees('just-me.is-in', 'Nobody is told')
    await goesToJustMe(meera)
    await meera.sees('circle.card', 'fell asleep')
  },
}
