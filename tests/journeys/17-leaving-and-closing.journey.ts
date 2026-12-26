import { expect } from 'vitest'
import { appaTells, invites, posts, sends, theRamans, writes } from './support/doings'
import { journey } from './support/journey'
import { closesAccount } from './support/person'

journey('Ravi leaves the family’s circle, and comes back', { rules: ['8.5', '9.9', '13.5', '13.10'] }, async (all) => {
  const { say, onlyTheseSee } = all
  const { arjun, meera, ravi, nila, circle } = await theRamans(all)
  const [his, hers] = [await posts(ravi, 'My first bicycle', [circle]), await posts(meera, 'My doll', [circle])]
  await onlyTheseSee({ kind: 'post', id: his.id }, [arjun, meera, ravi])

  say('Ravi goes. The circle is closed to him, and nothing of his is there any more. He keeps his own post.')
  await nila.cannot('leaveCircle', { circleId: circle.id })
  await ravi.does('leaveCircle', { circleId: circle.id })
  await onlyTheseSee({ kind: 'circle', id: circle.id }, [arjun, meera])
  await onlyTheseSee({ kind: 'post', id: hers.id }, [arjun, meera])
  await ravi.does('seePost', { postId: his.id })

  say('Arjun asks him back, and he comes. He can post there as before.')
  const link = await invites(arjun, circle, 'Ravi')
  await ravi.with(link).does('acceptInvitation')
  await onlyTheseSee({ kind: 'circle', id: circle.id }, [arjun, meera, ravi])
  const again = await posts(ravi, 'I missed you', [circle])
  await onlyTheseSee({ kind: 'post', id: again.id }, [arjun, meera, ravi])
})

journey(
  'Arjun closes a circle for everybody, and Ravi brings it back',
  { rules: ['11.12', '11.17', '11.18'] },
  async (all) => {
    const { say, place, phone, onlyTheseSee } = all
    const family = await theRamans(all)
    const { arjun, meera, ravi, nila, vikram, circle } = family
    await arjun.does('changeMember', { circleId: circle.id, personId: ravi.id, role: 'core' })
    const { storyId } = await appaTells(all, family)
    const picture = await sends(place, meera, 'picture')
    const post = await posts(meera, 'The old house', [circle], { mediaIds: [picture] })
    const hers = await meera.does('startCircle', { name: 'Cousins' })
    const closing = { circleId: circle.id, name: circle.name }

    say('Meera can’t close it. Arjun can’t either with a wrong name or a wrong password.')
    const proof = await arjun.proves('close_circle')
    await meera.cannot('closeCircle', { ...closing, proof: await meera.proves('close_circle') })
    await nila.cannot('closeCircle', { ...closing, proof: await nila.proves('close_circle') })
    expect((await arjun.tries('closeCircle', { ...closing, name: 'Raman', proof })).ok).toBe(false)
    await arjun.cannot('closeCircle', { ...closing, proof: { password: 'a-wrong-guess' } }, 'wrong_credentials')
    await arjun.does('seeCircle', { circleId: circle.id })

    say('A plain yes isn’t enough, because Appa’s story is in it.')
    expect((await arjun.does('seeClosure', { circleId: circle.id })).needs).toBe('name_and_proof')
    // What it needs would say that something is in it, so only whoever could close it hears that.
    for (const somebody of [meera, nila, vikram]) await somebody.cannot('seeClosure', { circleId: circle.id })
    await arjun.cannot('closeCircle', { circleId: circle.id }, 'circle_not_empty')
    const invitation = await invites(arjun, circle, 'Suresh')

    say('With both he can. The circle and Appa’s story are gone for everyone. Meera’s other circle is as it was.')
    await arjun.does('closeCircle', { ...closing, proof })
    await onlyTheseSee({ kind: 'circle', id: circle.id }, [])
    await onlyTheseSee({ kind: 'turn', id: storyId }, [])
    await onlyTheseSee({ kind: 'circle', id: hers.id }, [meera])

    say('Nobody else can open what she had shared there.')
    for (const somebody of [arjun, nila, vikram]) {
      await somebody.cannot('seePost', { postId: post.id })
      await somebody.cannot('seeMedia', { mediaId: picture })
    }

    say('Ravi ran it too, so he can bring it back, and Meera can’t. Everybody finds again what was there.')
    expect((await meera.does('seeClosedCircles')).items).toEqual([])
    await meera.cannot('bringCircleBack', { circleId: circle.id })
    expect((await ravi.does('seeClosedCircles')).items).toMatchObject([{ id: circle.id, name: circle.name }])
    await ravi.does('bringCircleBack', { circleId: circle.id })
    await onlyTheseSee({ kind: 'circle', id: circle.id }, [arjun, meera, ravi])
    await onlyTheseSee({ kind: 'turn', id: storyId }, [arjun, meera, ravi])
    await onlyTheseSee({ kind: 'post', id: post.id }, [arjun, meera, ravi])

    say('The invitation that was open when it closed is as dead as before.')
    expect((await phone().with(invitation).tries('seeInvitation', {})).ok).toBe(false)
  },
)

journey('A closed circle goes for good after its days', { rules: ['11.19', '19.6'], needs: ['time'] }, async (all) => {
  const { say, place, onlyTheseSee } = all
  const { arjun, meera, circle } = await theRamans(all)
  const post = await posts(meera, 'The old house', [circle])

  say('Arjun closes the circle, and starts a new one with the same name.')
  await arjun.does('closeCircle', { circleId: circle.id, name: circle.name, proof: await arjun.proves('close_circle') })
  const another = await arjun.does('startCircle', { name: circle.name })
  await onlyTheseSee({ kind: 'circle', id: another.id }, [arjun])

  say('After 40 days nobody can bring the first one back. Meera still has her post, and the new circle is there.')
  await place.daysPass(40)
  await place.nightPasses()
  for (const person of [arjun, meera]) await person.does('signIn', person.login ?? { email: '', password: '' })
  expect((await arjun.does('seeClosedCircles')).items).toEqual([])
  await arjun.cannot('bringCircleBack', { circleId: circle.id })
  await onlyTheseSee({ kind: 'post', id: post.id }, [meera])
  await onlyTheseSee({ kind: 'circle', id: another.id }, [arjun])
})

journey('Meera closes her account', { rules: ['11.3', '19.6'] }, async (all) => {
  const { say, place, phone, onlyTheseSee } = all
  const { arjun, meera, ravi, circle } = await theRamans(all)
  const picture = await sends(place, meera, 'picture')
  const post = await posts(meera, 'The beach at last', [circle], { mediaIds: [picture] })
  const [toArjun, toMeera] = [
    await writes(meera, circle, arjun, { text: 'Keep this one' }),
    await writes(arjun, circle, meera, { text: 'Mine to keep' }),
  ]
  await onlyTheseSee({ kind: 'letter', id: toArjun.id }, [arjun, meera])
  await onlyTheseSee({ kind: 'letter', id: toMeera.id }, [arjun, meera])
  const alone = await meera.does('startCircle', { name: 'Only me' })

  say('Arjun can’t close his while he is the only one who runs a circle with others in it.')
  await arjun.cannot('closeAccount', { proof: await arjun.proves('close_account') }, 'last_core_member')
  await meera.cannot('closeAccount', { proof: { password: 'a-wrong-guess' } }, 'wrong_credentials')

  say('Meera can. Her phone is signed out, her posts and pictures are gone, and so is the circle she was alone in.')
  const login = meera.login ?? { email: '', password: '' }
  await closesAccount(meera)
  await meera.cannot('seeProfile', {}, 'sign_in_required')
  await phone().cannot('signIn', login, 'wrong_credentials')
  await onlyTheseSee({ kind: 'post', id: post.id }, [])
  await onlyTheseSee({ kind: 'file', id: picture }, [])
  await onlyTheseSee({ kind: 'circle', id: alone.id }, [])
  await onlyTheseSee({ kind: 'circle', id: circle.id }, [arjun, ravi])

  say('Arjun keeps the letter he wrote. It no longer says to whom.')
  const kept = await arjun.does('seeLetter', { letterId: toMeera.id })
  expect(kept).toMatchObject({ text: 'Mine to keep', to: { name: null } })
  const left = JSON.stringify([await arjun.does('seeTimeline'), await arjun.does('seeCircle', { circleId: circle.id })])
  expect(left).not.toContain('The beach at last')
  expect(left).not.toContain('Meera')
})
