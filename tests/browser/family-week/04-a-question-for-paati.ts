import type { Chapter } from '../support/family-week'
import { sends, talks } from './together'

const QUESTION = 'What trouble did I cause when I was small?'
/** Part of what she says. It is rehearsed, because no AI hears her here. */
const HEARD = 'பாட்டி சிரிச்சா.'
const BACK = 'Thank you, Paati. I had no idea.'

export const aQuestionForPaati: Chapter = {
  title: 'A question for Paati',
  phones: ['Arjun', 'Paati', 'Suresh'],
  async plays({ phone, tells, translated }) {
    const [arjun, paati, suresh] = [phone('Arjun'), phone('Paati'), phone('Suresh')]
    tells('Arjun writes English. On his own page he says yes to AI, so that Paati can read him in Tamil.')
    await arjun.goesHome()
    await arjun.taps('me.open')
    await arjun.taps('me.ai-yes')
    await arjun.sees('me.ai-since')
    await arjun.goesHome()
    tells('Arjun asks Paati something he always wanted to know.')
    await arjun.taps('home.ask')
    await arjun.taps('ask.who', 'Paati')
    await arjun.taps('ask.write')
    await arjun.types('ask.question', QUESTION)
    await arjun.taps('ask.send')
    await arjun.goesHome()

    tells('Paati finds it at home, in Tamil. AI translated it, and the page says so.')
    await paati.seesAtHome('home.new-question')
    await paati.taps('home.new-question')
    // Whoever is quicker than AI is told once it is in Tamil, and taps to read it.
    await paati.seesOneOf('theirs.by-ai', 'theirs.show')
    if (await paati.isThere('theirs.show')) await paati.taps('theirs.show')
    await paati.sees('answer.question', translated(QUESTION, 'ta-IN'))
    await paati.sees('theirs.by-ai')
    tells('She just talks, in Tamil, and has nothing to type.')
    await talks(paati, 'answer')
    if (await paati.isThere('answer.ai-yes')) await paati.taps('answer.ai-yes')
    await paati.taps('answer.send')
    await paati.sees('answer.thanks')

    tells('Arjun hears her own voice. Her words are beside it, and AI has put them into English.')
    await arjun.seesAtHome('home.new-answer')
    await arjun.taps('home.new-answer')
    await arjun.taps('listen.play')
    await arjun.sees('listen.words', translated(HEARD, 'en-IN'))
    await arjun.sees('listen.words', 'Written down by AI')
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
    tells('Paati reads his thanks in Tamil too.')
    await paati.finds(translated(BACK, 'ta-IN'))
    await suresh.goesToCircle('Raman family')
    await suresh.taps('circle.card', 'What trouble')
    await suresh.finds('I hid the tooth')
    await suresh.findsNothingOf(BACK)
  },
}
