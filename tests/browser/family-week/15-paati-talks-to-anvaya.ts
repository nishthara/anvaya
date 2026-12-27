import type { Chapter } from '../support/family-week'
import type { FamilyPhone } from '../support/family-phone'
import { sends, talks } from './together'

const QUESTION = 'How do you make your lime pickle?'
const LETTER = 'Come on Sunday. I will show you.'
const ASKED = 'What shall I cook for you on Sunday?'

/** What she says is rehearsed, always in the same order, because no AI hears her here. */
export const paatiTalksToAnvaya: Chapter = {
  title: 'Paati talks to Anvaya',
  phones: ['Paati', 'Arjun'],
  async plays({ phone, tells }) {
    const [paati, arjun] = [phone('Paati'), phone('Arjun')]
    tells('Arjun asks Paati something.')
    await arjun.goesHome()
    await arjun.taps('home.ask')
    await asks(arjun, 'Paati', QUESTION)
    // It has to be there before Paati speaks: what is heard is rehearsed, and comes only once.
    await paati.seesAtHome('home.new-question')

    tells('Paati doesn’t look for anything. She presses one button and asks: “Any new messages?”')
    await talksToAnvaya(paati)
    tells('There is something from Arjun. Nothing opens by itself.')
    await paati.sees('talking.thing', 'Arjun')
    tells('“Play the one from Arjun.” She taps it, and answers in her own voice.')
    await paati.taps('talking.press')
    await saysIt(paati)
    await paati.taps('talking.thing', 'Arjun')
    await paati.sees('answer.question')
    await talks(paati, 'answer')
    await paati.taps('answer.send')
    await paati.sees('answer.thanks')

    tells('“Send a message to Arjun.” Anvaya shows whom it understood, and sends nothing itself.')
    await talksToAnvaya(paati)
    await paati.taps('talking.go', 'Arjun')
    tells('She writes it on the ordinary page, and sends it herself.')
    await paati.sees('post.only', 'Arjun')
    await paati.taps('post.way-write')
    await paati.types('post.words', LETTER)
    await sends(paati, 'post', 'post.done')
    tells('Arjun finds it at home, and opens it.')
    await arjun.seesAtHome('home.new-letter')
    await arjun.taps('home.new-letter')
    await arjun.finds(LETTER)

    tells('Now she says something that Anvaya doesn’t understand. Three ordinary buttons are there.')
    await talksToAnvaya(paati)
    await paati.sees('talking.news')
    await paati.sees('talking.write')
    await paati.taps('talking.ask')
    await asks(paati, 'Arjun', ASKED)
    await arjun.seesAtHome('home.new-question')
    await arjun.taps('home.new-question')
    await arjun.finds(ASKED)
  },
}

async function asks(one: FamilyPhone, whom: string, question: string): Promise<void> {
  await one.taps('ask.who', whom)
  await one.taps('ask.write')
  await one.types('ask.question', question)
  await one.taps('ask.send')
  // Until it has gone, the page still has its way back, which leaves in the next moment.
  await one.sees('go.home')
}

/** From home. Nothing speaks or listens until this one press: then it says hello, and after that it listens by itself. */
async function talksToAnvaya(one: FamilyPhone): Promise<void> {
  await one.goesHome()
  await one.taps('talking.open')
  await one.taps('talking.press')
  await saysIt(one)
}

/** For a little longer than a second. Anything shorter is taken for a slip. */
async function saysIt(one: FamilyPhone): Promise<void> {
  await one.sees('talking.listening')
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await one.taps('talking.stop')
}
