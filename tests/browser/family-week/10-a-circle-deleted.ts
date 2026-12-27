import type { Chapter } from '../support/family-week'
import { comesIn, invites, PASSWORD, sends, startsAnotherCircle } from './together'

export const aCircleDeleted: Chapter = {
  title: 'Arjun looks after a circle',
  phones: ['Arjun', 'Suresh', 'Nila'],
  async plays({ phone, tells, timeGoesBy }) {
    const [arjun, suresh, nila] = [phone('Arjun'), phone('Suresh'), phone('Nila')]
    await timeGoesBy({ until: '2027-01-18T18:00:00+05:30' })
    tells('Arjun starts a third circle, for the cousins.')
    await startsAnotherCircle(arjun, 'Cousins')
    await arjun.taps('invite.open')
    await comesIn(suresh, await invites(arjun, 'Suresh'))
    await arjun.taps('invite.another')
    await comesIn(nila, await invites(arjun, 'Nila'))

    tells('Nila asks who comes along in May.')
    await nila.goesToCircle('Cousins')
    await nila.taps('post.open')
    await nila.taps('post.way-write')
    await nila.types('post.words', 'Who comes along to Ooty in May?')
    await sends(nila, 'post', 'post.done')
    tells('And Suresh shares something that Arjun would rather not have there.')
    await suresh.goesToCircle('Cousins')
    await suresh.taps('post.open')
    await suresh.taps('post.way-write')
    await suresh.types('post.words', 'Nila failed her driving test again')
    await sends(suresh, 'post', 'post.done')
    tells('Arjun looks after this circle, so he can take it out. Suresh keeps it.')
    await arjun.goesToCircle('Cousins')
    await arjun.taps('circle.card', 'driving test')
    await arjun.taps('taking.runs')
    await arjun.taps('taking.yes')
    await arjun.taps('taking.done')
    await arjun.goesToCircle('Cousins')
    await arjun.findsNothingOf('driving test')

    tells('He deletes the whole circle. He types its name, so that it never happens by mistake.')
    await suresh.goesToCircle('Cousins')
    await arjun.taps('care.open')
    await arjun.taps('circle.delete')
    await arjun.types('delete.name', 'Cousins')
    await arjun.types('delete.password', PASSWORD)
    await arjun.taps('delete.yes')
    await arjun.sees('delete.done')
    await suresh.sees('calm.gone')
    tells('He changes his mind. For some days he can bring it back, with everything in it.')
    await arjun.taps('deleted.open')
    await arjun.taps('deleted.bring-back')
    await arjun.taps('deleted.yes')
    await arjun.taps('deleted.back')
    await arjun.sees('circle.person', 'Suresh')
    await suresh.goesToCircle('Cousins')
    await suresh.sees('circle.card', 'Ooty')
    await suresh.findsNothingOf('driving test')
  },
}
