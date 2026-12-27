import type { Chapter } from '../support/family-week'
import { MANGOES } from './pictures'
import { livesIn, sends } from './together'

export const nowOnADayAndSlowly: Chapter = {
  title: 'Now, on a day, and by slow post',
  phones: ['Arjun', 'Paati', 'Suresh'],
  async plays({ phone, tells, timeGoesBy }) {
    const [arjun, paati, suresh, meera] = [phone('Arjun'), phone('Paati'), phone('Suresh'), phone('Meera')]
    await timeGoesBy({ until: '2027-01-07T09:00:00+05:30' })
    await livesIn(arjun, 'Bengaluru', 'IN')
    await livesIn(meera, 'Bengaluru', 'IN')
    await livesIn(paati, 'Madurai', 'IN')
    await livesIn(suresh, 'Berlin', 'DE')

    tells('Arjun shares something now. The others have it at once.')
    await arjun.goesToCircle('Raman family')
    await arjun.taps('post.open')
    await arjun.taps('post.way-picture')
    await arjun.choosesPicture('post.choose-picture', MANGOES)
    await arjun.sees('post.file')
    await arjun.types('post.words', 'The first mangoes on our tree')
    await sends(arjun, 'post', 'post.done')
    await paati.goesToCircle('Raman family')
    await paati.taps('circle.card', 'The first mangoes')
    await paati.sees('thing.file')

    tells('This one comes on a day: Pongal, a week from now.')
    await arjun.goesToCircle('Raman family')
    await arjun.taps('post.open')
    await arjun.taps('post.way-write')
    await arjun.types('post.words', 'Happy Pongal, all of you!')
    await arjun.taps('post.when-day')
    await arjun.picks('post.day', '2027-01-14')
    await sends(arjun, 'post', 'post.done')

    tells('Suresh writes from Berlin by slow post. It takes days, as a real letter does.')
    await suresh.goesToCircle('Raman family')
    await suresh.taps('circle.person', 'Paati')
    await suresh.taps('post.open-to-one')
    await suresh.taps('post.way-write')
    await suresh.types('post.words', 'Dear Amma, it snowed today. I made your rasam.')
    await suresh.taps('post.when-slow')
    await sends(suresh, 'post', 'post.done')

    tells('Paati sees that something is coming, and from whom. Not what is in it.')
    await paati.goesHome()
    await paati.sees('home.envelope', 'Arjun')
    await paati.sees('home.envelope', 'Suresh')
    await paati.findsNothingOf('it snowed today')
    await timeGoesBy({ until: '2027-01-14T10:00:00+05:30' })

    tells('It is Pongal. Both have come.')
    await suresh.goesToCircle('Raman family')
    await suresh.taps('circle.card', 'Happy Pongal')
    await suresh.sees('thing.words')
    await paati.goesHome()
    await paati.taps('me.open')
    await paati.taps('timeline.open')
    await paati.taps('circle.card', 'it snowed today')
    await paati.sees('thing.words')
    // What was only for Paati is nowhere in the circle.
    await meera.goesToCircle('Raman family')
    await meera.sees('circle.card', 'Happy Pongal')
    await meera.findsNothingOf('it snowed today')
  },
}
