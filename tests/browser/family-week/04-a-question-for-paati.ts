import type { Chapter } from '../support/family-week'
import { sends, talks } from './together'

const BACK = 'Thank you, Paati. I had no idea.'

export const aQuestionForPaati: Chapter = {
  title: 'A question for Paati',
  phones: ['Arjun', 'Paati', 'Suresh'],
  async plays({ phone, tells }) {
    const [arjun, paati, suresh] = [phone('Arjun'), phone('Paati'), phone('Suresh')]
    tells('Arjun asks Paati something he always wanted to know.')
    await arjun.taps('home.ask')
    await arjun.taps('ask.who', 'Paati')
    await arjun.taps('ask.write')
    await arjun.types('ask.question', 'What trouble did I cause when I was small?')
    await arjun.taps('ask.send')
    await arjun.goesHome()

    tells('Paati finds it at home, in Tamil. She just talks, and has nothing to type.')
    await paati.seesAtHome('home.new-question')
    await paati.taps('home.new-question')
    await paati.sees('answer.question')
    await talks(paati, 'answer')
    if (await paati.isThere('answer.ai-yes')) await paati.taps('answer.ai-yes')
    await paati.taps('answer.send')
    await paati.sees('answer.thanks')

    tells('Arjun hears her own voice, with her words beside it.')
    await arjun.seesAtHome('home.new-answer')
    await arjun.taps('home.new-answer')
    await arjun.taps('listen.play')
    await arjun.sees('listen.words')
    await arjun.taps('listen.yes-its-them')
    await arjun.sees('gathering.add-side')

    tells('Suresh was there too. He adds his side.')
    await suresh.goesToCircle('Raman family')
    await suresh.taps('circle.card', 'What trouble')
    await suresh.taps('gathering.add-side')
    await suresh.taps('side.write')
    await suresh.types('side.words', 'I hid the tooth. I still have it.')
    await sends(suresh, 'side', 'side.done')

    tells('Arjun says something back that only Paati hears.')
    await arjun.sees('gathering.side')
    await arjun.finds('I hid the tooth')
    await arjun.taps('say-to.open', 'Paati')
    await arjun.taps('say-to.write')
    await arjun.types('say-to.words', BACK)
    await sends(arjun, 'say-to', 'say-to.back')
    await paati.goesToCircle('Raman family')
    await paati.taps('circle.card', 'What trouble')
    await paati.finds(BACK)
    await suresh.goesToCircle('Raman family')
    await suresh.taps('circle.card', 'What trouble')
    await suresh.finds('I hid the tooth')
    await suresh.findsNothingOf(BACK)
  },
}
