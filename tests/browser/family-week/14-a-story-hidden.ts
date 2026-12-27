import type { Chapter } from '../support/family-week'

const SIDE = 'I hid the tooth'

export const aStoryHidden: Chapter = {
  title: 'A story is hidden, and comes back',
  phones: ['Arjun', 'Suresh', 'Paati'],
  async plays({ phone, tells }) {
    const [arjun, suresh, paati] = [phone('Arjun'), phone('Suresh'), phone('Paati')]
    await suresh.goesToCircle('Raman family')
    await suresh.taps('circle.card', 'What trouble')
    await paati.goesToCircle('Raman family')
    await paati.taps('circle.card', 'What trouble')
    await paati.finds(SIDE)
    tells('Arjun looks after this circle. He hides what Suresh said about the tooth.')
    await arjun.goesToCircle('Raman family')
    await arjun.taps('circle.card', 'What trouble')
    await arjun.taps('taking.runs', SIDE)
    await arjun.taps('taking.yes')
    await arjun.taps('taking.done')
    await paati.losesSightOf(SIDE)
    tells('Suresh keeps it. He reads that he did nothing wrong, and whom to contact.')
    await suresh.sees('story.hidden', 'You did nothing wrong')
    await suresh.sees('story.hidden', 'contact Arjun')
    await suresh.sees('story.contact', 'Arjun')
    await suresh.finds(SIDE)
    tells('They have talked. Arjun shows it again, and everybody has it back.')
    await arjun.goesToCircle('Raman family')
    await arjun.taps('care.open')
    await arjun.taps('hidden.show')
    await arjun.sees('hidden.back')
    await paati.finds(SIDE)
    await suresh.losesSightOf('You did nothing wrong')
    await suresh.finds(SIDE)
  },
}
