import type { FamilyPhone } from '../support/family-phone'
import type { Chapter } from '../support/family-week'
import { PASSWORD, opensAnAccount, sends } from './together'

const WORDS = 'Whoever buys that flat will be sorry!'

export const somethingIsWrong: Chapter = {
  title: 'Something is wrong',
  phones: ['Meera', 'Suresh', 'Lakshmi'],
  async plays({ phone, tells, restarts }) {
    const [meera, suresh, lakshmi] = [phone('Meera'), phone('Suresh'), phone('Lakshmi')]
    const [arjun, paati] = [phone('Arjun'), phone('Paati')]
    await opensAnAccount(lakshmi)
    await restarts({ ADMINS: await lakshmi.itsId() })

    tells('Suresh is angry about a leaking roof, and writes this.')
    await suresh.goesToCircle('Raman family')
    await suresh.taps('post.open')
    await suresh.taps('post.way-write')
    await suresh.types('post.words', WORDS)
    await sends(suresh, 'post', 'post.done')
    tells('Meera takes it for a threat, and says that something is wrong. It is gone for her at once.')
    await reports(meera)
    await meera.goesToCircle('Raman family')
    await meera.findsNothingOf(WORDS)
    tells('Arjun still sees it, and is told nothing of what she did.')
    await arjun.goesToCircle('Raman family')
    await arjun.sees('circle.card', WORDS)
    await arjun.findsNothingOf('Meera said')

    tells('Paati says the same. With two, nobody in the circle sees it meanwhile.')
    await reports(paati)
    await arjun.losesSightOf(WORDS)
    tells('Suresh isn’t told who it was. He asks for a person to look.')
    await suresh.goesToCircle('Raman family')
    await suresh.taps('circle.card', WORDS)
    await suresh.taps('dispute.open')
    await suresh.taps('dispute.yes')
    await suresh.sees('dispute.waits')

    tells('Lakshmi looks after Anvaya. She sees this one thing, not whose it is or who said so.')
    await lakshmi.opensAdmin()
    await lakshmi.types('admin.password', PASSWORD)
    await lakshmi.taps('admin.enter')
    await lakshmi.taps('admin.case')
    await lakshmi.taps('admin.look')
    await lakshmi.sees('admin.evidence', WORDS)
    await lakshmi.findsNothingOf('Suresh')
    await lakshmi.findsNothingOf('Meera')
    tells('She finds that it is no threat. The others see it again, but not Meera and Paati.')
    await lakshmi.taps('admin.open')
    await lakshmi.sees('admin.done')
    await arjun.sees('circle.card', WORDS)
    await meera.goesToCircle('Raman family')
    await meera.findsNothingOf(WORDS)
  },
}

async function reports(one: FamilyPhone): Promise<void> {
  await one.goesToCircle('Raman family')
  await one.taps('circle.card', WORDS)
  await one.taps('report.open')
  await one.taps('report.kind', 'A threat')
  await one.taps('report.send')
  await one.sees('report.done')
}
