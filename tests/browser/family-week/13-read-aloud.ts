import type { Chapter } from '../support/family-week'
import { talks } from './together'

export const readAloud: Chapter = {
  title: 'Read aloud',
  phones: ['Paati', 'Suresh', 'Arjun'],
  async plays({ phone, tells }) {
    const [paati, suresh, arjun] = [phone('Paati'), phone('Suresh'), phone('Arjun')]
    tells('Suresh wrote his side. On his own page he says yes to AI, so that it may be read aloud.')
    await suresh.goesHome()
    await suresh.taps('me.open')
    await suresh.taps('me.ai-yes')
    await suresh.sees('me.ai-since')
    tells('Paati doesn’t have to read it: AI reads it to her.')
    await paati.goesToCircle('Raman family')
    await paati.taps('circle.card', 'What trouble')
    await paati.taps('story.read', 'I hid the tooth')
    // Whoever taps before the page knows that there is one way only is asked which one.
    await paati.seesOneOf('aloud.play', 'story.read-standard')
    if (await paati.isThere('story.read-standard')) await paati.taps('story.read-standard')
    await paati.taps('aloud.play')
    await paati.sees('aloud.made-voice', 'standard voice')

    tells('She lends her own voice to the family, for tales. She reads a few lines, and seven promises.')
    await paati.goesHome()
    await paati.taps('me.open')
    await paati.taps('voice.open')
    // At least three seconds are needed for a voice.
    await talks(paati, 'voice', 4000)
    await paati.taps('voice.circle', 'Raman family')
    await paati.taps('voice.agree')
    await paati.taps('voice.lend')
    await paati.sees('voice.lent')
    tells('Now Arjun can have a tale read in her voice.')
    await arjun.goesToCircle('Raman family')
    await arjun.taps('aloud.open')
    await arjun.taps('aloud.tale')
    await arjun.taps('aloud.voice', 'Paati')
    await arjun.taps('aloud.ask')
    await arjun.taps('aloud.play', 'Paati never recorded this')
    tells('It always says that AI made this, and that Paati never recorded it.')
    await arjun.sees('aloud.made-voice', 'Paati never recorded this')
  },
}
