import { expect } from 'vitest'
import {
  answers,
  APPA,
  asks,
  invites,
  lastIn,
  posts,
  saysWhoseChild,
  sends,
  withoutAccount,
  writes,
} from './support/doings'
import { journey } from './support/journey'
import { closesAccount } from './support/person'

/**
 * The only one that a release needs at the real services. So it has as few people as it can, and looks at every list
 * only for what is private.
 */
journey(
  'One family does each important thing once',
  {
    rules: ['1.1', '1.2', '3.1', '4.1', '5.1', '11.3', '12.2', '13.3', '17.1', '21.15', '21.16', '28.1'],
    needs: ['ai'],
  },
  async (all) => {
    const { say, place, home, phone, arrives, joins, onlyTheseSee } = all

    say('Arjun opens an account, and chooses another password. He signs out, and in again only with the new one.')
    const arjun = await arrives('Arjun')
    const [old, password] = [{ email: '', password: '', ...arjun.login }, 'jasmine-by-the-well']
    await arjun.does('addPassword', { password, proof: { password: old.password } })
    await arjun.does('signOut')
    await arjun.cannot('signIn', old, 'wrong_credentials')
    arjun.login = { email: old.email, password }
    await arjun.does('signIn', arjun.login)
    const nila = await arrives('Nila')

    say(
      'He starts a circle with Appa in it. Meera joins with the link that he gives her. Nila next door sees nothing of it.',
    )
    const circle = await arjun.does('startCircle', { name: 'Raman family', teller: APPA })
    const inIt = { circleId: circle.id }
    const meera = await joins('Meera', await invites(arjun, circle, 'Meera'))
    expect((await meera.does('seeCircle', inIt)).members).toHaveLength(3)
    await nila.cannot('seeCircle', inIt)

    say('Appa has no account. He answers by voice through a link, and says no to AI. The family hears him.')
    const { thread, linkUrl } = await asks(arjun, circle, withoutAccount(circle), { withoutJoining: true })
    const appasPhone = await answers(all, linkUrl)
    await appasPhone.cannot('seeQuestion', {}, 'link_unusable')
    const story = await place.eventually(() => lastIn(arjun, thread.id))
    expect(story).toMatchObject({ hasAudio: true, understanding: null })
    const heard = { turnId: story.id }
    await meera.cannot('play', heard)
    await arjun.does('confirmSpeaker', heard)
    const { url: sound } = await place.eventually(() => meera.does('play', heard))
    expect((await place.open(sound))?.length).toBeGreaterThan(100)
    await nila.cannot('play', heard)

    say('Meera posts a picture for the family, and something only for herself.')
    const picture = await sends(place, meera, 'picture')
    const { id: postId } = await posts(meera, 'The well in June', [circle], { mediaIds: [picture] })
    await place.eventually(() => arjun.does('seePost', { postId }))
    const { url } = await arjun.does('seeMedia', { mediaId: picture })
    expect(await place.open(url ?? '')).not.toBeNull()
    await nila.cannot('seePost', { postId })
    await nila.cannot('seeMedia', { mediaId: picture })
    const secret = await posts(meera, 'What I tell nobody')
    await onlyTheseSee({ kind: 'post', id: secret.id }, [meera])

    say('Arjun writes her a letter, and it is there at once.')
    const { id: letterId } = await writes(arjun, circle, meera, { text: 'The jackfruit is ripe' })
    await place.eventually(() => meera.does('seeLetter', { letterId }))
    await nila.cannot('seeLetter', { letterId })

    say('He says yes to AI for himself, so she can read it in Tamil.')
    await arjun.does('setConsent', { kind: 'ai_processing', granted: true })
    const inTamil = { letterId, language: 'ta-IN' } as const
    await meera.does('readLetterIn', inTamil)
    await place.eventually(async () => {
      expect((await meera.does('seeLetterIn', inTamil)).status).toBe('ready')
    })

    say('Meera says yes for her daughter, and Arjun says whose child it is. Only then does the family’s page show her.')
    await arjun.does('changeMember', { ...inIt, personId: meera.id, role: 'core' })
    const about = { name: 'Kuttima', ageBand: '4-6', iAmTheirGuardian: true } as const
    const child = await meera.does('createChild', { ...inIt, ...about })
    const children = async () => (await arjun.does('seeCircleChildren', inIt)).items
    await meera.does('allowChild', { childId: child.id, ...inIt })
    expect(await children()).toEqual([])
    await saysWhoseChild(meera, arjun, { childId: child.id, ...inIt })
    expect(await children()).toMatchObject([{ id: child.id, parents: [{ personId: meera.id }] }])
    await arjun.cannot('seeChild', { childId: child.id })
    await nila.cannot('seeCircleChildren', inIt)

    say('Arjun reports her post, so it is gone for him. He takes the report back.')
    const { id: reportId } = await arjun.does('report', { what: { kind: 'post', id: postId }, category: 'other' })
    await arjun.cannot('seePost', { postId })
    await arjun.does('takeBackReport', { reportId })
    await arjun.does('seePost', { postId })

    say('He leaves the page open. She takes back the post, and the page is told to ask.')
    const line = await place.line(arjun.cookies(), home)
    expect(line.refused).toBeNull()
    const before = line.heard().length
    await meera.does('unsharePost', { postId, ...inIt })
    await place.eventually(() => {
      expect(line.heard().length).toBeGreaterThan(before)
      return Promise.resolve()
    })
    await arjun.cannot('seePost', { postId })

    say('Arjun closes the circle, and Meera her account. Neither is there any more.')
    await arjun.does('closeCircle', { ...inIt, name: circle.name, proof: await arjun.proves('close_circle') })
    await meera.cannot('seeCircle', inIt)
    await meera.cannot('play', heard)
    await closesAccount(meera)
    await phone().cannot('signIn', meera.login ?? { email: '', password: '' }, 'wrong_credentials')
  },
)
