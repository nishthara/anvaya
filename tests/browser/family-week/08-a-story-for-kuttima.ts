import type { Chapter } from '../support/family-week'
import { PASSWORD } from './together'

export const aStoryForKuttima: Chapter = {
  title: 'Paati’s story, for Kuttima',
  phones: ['Paati', 'Arjun'],
  async plays({ phone, tells, timeGoesBy }) {
    const [paati, arjun] = [phone('Paati'), phone('Arjun')]
    await timeGoesBy({ until: '2027-01-16T17:00:00+05:30' })
    tells('AI has made a puppet show of what Paati told. Arjun looks at every scene first.')
    await arjun.goesToCircle('Raman family')
    await arjun.taps('circle.card', 'What trouble')
    await arjun.taps('puppets.open')
    await arjun.sees('puppets.take-out')
    await arjun.taps('puppets.yes')
    await arjun.sees('puppets.shown')
    tells('Now it plays with her voice, on Paati’s phone too.')
    await paati.goesToCircle('Raman family')
    await paati.taps('circle.card', 'What trouble')
    await paati.sees('puppets.open')
    await paati.taps('listen.play')
    await paati.sees('puppets.stage')

    tells('Arjun puts it on Kuttima’s shelf. He has to hear it first.')
    await arjun.taps('shelf.choose')
    await arjun.types('shelf.title', 'The tooth that went away')
    await arjun.taps('shelf.look')
    await arjun.sees('shelf.play')
    expectNot(await arjun.isThere('shelf.put'), 'Arjun can put it there without hearing it')
    await arjun.taps('shelf.play')
    await arjun.taps('shelf.put')
    await arjun.taps('shelf.back')

    tells('Then he gives Kuttima the phone, for a short while.')
    await arjun.taps('child.hand-over')
    await arjun.taps('view.limit')
    await arjun.taps('view.open')
    tells('This is all there is for her: Paati’s story, and no way into the rest.')
    await arjun.taps('view.story', 'The tooth that went away')
    await arjun.taps('view.play')
    await arjun.sees('show.scene')
    expectNot(await arjun.isThere('go.home'), 'Kuttima gets home from there')
    await arjun.taps('view.back')
    tells('Arjun takes his phone back with his password.')
    await arjun.taps('view.leave')
    await arjun.types('view.password', PASSWORD)
    await arjun.taps('view.yes-leave')
    await arjun.seesOneOf('child.hand-over', 'children.child')
  },
}

function expectNot(is: boolean, what: string): void {
  if (is) throw new Error(what)
}
