import type { Chapter } from '../support/family-week'
import { KUTTIMA, MEERA } from './pictures'
import { comesIn, invites, opensAnAccount, sends } from './together'

export const ownCircle: Chapter = {
  title: 'Arjun’s own small circle',
  phones: ['Arjun', 'Meera'],
  async plays({ phone, tells, timeGoesBy }) {
    const [arjun, meera] = [phone('Arjun'), phone('Meera')]
    await opensAnAccount(arjun)
    tells('Arjun starts a small circle, for three.')
    await arjun.types('circle.name', 'The three of us')
    await arjun.taps('circle.start')
    tells('He invites Meera. She gets a private link from him.')
    await arjun.taps('invite.open')
    const link = await invites(arjun, 'Meera')
    tells('Meera opens it, and she is in.')
    await comesIn(meera, link)

    tells('Kuttima gets a page. She is two, so her parents decide for her.')
    await arjun.goesToCircle('The three of us')
    await arjun.taps('circle.my-children')
    await arjun.taps('children.new')
    await arjun.types('child.name', 'Kuttima')
    await arjun.taps('child.guardian')
    await arjun.taps('child.make')
    await arjun.taps('whose.both')
    await arjun.taps('parent.ask', 'Meera')
    await arjun.taps('parent.yes-ask')
    await arjun.sees('parent.take-back')
    tells('Meera is asked too. The circle sees Kuttima only once both say yes.')
    await meera.sees('parent.request')
    await meera.taps('parent.circle')
    await meera.taps('parent.guardian')
    await meera.taps('parent.yes')
    await meera.sees('child.keep-out')

    tells('Arjun shares a photo of Meera.')
    await arjun.goesToCircle('The three of us')
    await arjun.taps('post.open')
    await arjun.taps('post.way-picture')
    await arjun.choosesPicture('post.choose-picture', MEERA)
    await arjun.sees('post.file')
    await arjun.types('post.words', 'Meera, first tea on our new balcony')
    await sends(arjun, 'post', 'post.done')
    tells('Meera has it at once.')
    await meera.goesToCircle('The three of us')
    await meera.taps('circle.card', 'first tea')
    await meera.sees('thing.file')

    tells('And this evening Kuttima said her first word.')
    await arjun.goesToCircle('The three of us')
    await arjun.taps('post.open')
    await arjun.taps('post.way-picture')
    await arjun.choosesPicture('post.choose-picture', KUTTIMA)
    await arjun.sees('post.file')
    await arjun.types('post.words', 'Her first word: nila. She pointed at the moon.')
    await arjun.taps('post.child', 'Kuttima')
    await sends(arjun, 'post', 'calm.opens')
    tells('What is about a child waits ten minutes, so that he could still stop it.')
    await meera.goesToCircle('The three of us')
    await meera.findsNothingOf('Her first word')
    await timeGoesBy({ minutes: 11 })
    tells('It stays with the three of them.')
    await meera.taps('circle.card', 'Her first word')
    await meera.sees('thing.file')
  },
}
