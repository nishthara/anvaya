import { expect } from 'vitest'
import { posts, shares, theRamans, theWaitGoesBy } from './support/doings'
import { journey } from './support/journey'
import type { Journey } from './support/journey'
import type { Person } from './support/person'

const BUJJI = { name: 'Bujji', ageBand: '4-6', iAmTheirGuardian: true } as const

/** Meera's daughter may be seen in the family's circle, and Arjun wrote something about her. */
async function aboutHer(all: Journey) {
  const family = await theRamans(all)
  const { arjun, meera, circle } = family
  await arjun.does('changeMember', { circleId: circle.id, personId: meera.id, role: 'core' })
  const child = await meera.does('createChild', { circleId: circle.id, ...BUJJI })
  await meera.does('allowChild', { childId: child.id, circleId: circle.id })
  const post = await posts(arjun, 'Which bus she takes to school', [circle])
  await all.onlyTheseSee({ kind: 'post', id: post.id }, [arjun, meera, family.ravi])
  return { ...family, child, post, what: { kind: 'post', id: post.id } as const }
}

async function onlyLine(author: Person, postId: Awaited<ReturnType<typeof aboutHer>>['post']['id']) {
  const [line] = (await author.does('seePost', { postId })).takenDown ?? []
  if (!line) throw new Error('It should be down')
  return line
}

journey(
  'Meera takes down what Arjun shared about her daughter',
  { rules: ['30.14', '30.15', '30.16', '30.17', '30.27'], needs: ['time'] },
  async (all) => {
    const { say, onlyTheseSee, place, phone } = all
    const { arjun, meera, ravi, nila, circle, child, post, what } = await aboutHer(all)

    say('Ravi has no child there, and Nila isn’t in the circle. Both hear only that there is nothing.')
    const input = { circleId: circle.id, what }
    for (const somebody of [ravi, nila, arjun]) await somebody.cannot('takeDown', input)

    say('Meera takes it down. It goes for everybody at once, and Arjun keeps it. He never reads who it was.')
    await meera.does('takeDown', input)
    await onlyTheseSee(what, [arjun])
    const his = JSON.stringify(await arjun.does('seePost', { postId: post.id }))
    for (const secret of [meera.id, meera.name, child.id, child.name]) expect(his).not.toContain(secret)
    const { mark } = await arjun.does('seePostSharing', { postId: post.id, circleId: circle.id })
    await arjun.cannot('sharePost', { postId: post.id, circleId: circle.id, mark }, 'taken_out')

    say(
      'He asks the parent, whoever that is. Only Meera reads it. She can open it again first, and only she can say yes.',
    )
    const { id: takenDownId } = await onlyLine(arjun, post.id)
    await ravi.cannot('askForItBack', { takenDownId })
    await meera.cannot('openTakenDown', { takenDownId })
    await arjun.does('askForItBack', { takenDownId })
    await phone().cannot('seeTakenDown', {}, 'sign_in_required')
    expect((await ravi.does('seeTakenDown')).items).toEqual([])
    expect((await meera.does('seeTakenDown')).items).toMatchObject([
      { id: takenDownId, isAskedFor: true, mayOpen: true },
    ])
    for (const somebody of [ravi, arjun]) await somebody.cannot('openTakenDown', { takenDownId })
    expect(await meera.does('openTakenDown', { takenDownId })).toEqual({
      text: 'Which bus she takes to school',
      media: [],
    })
    await arjun.cannot('letItBack', { takenDownId })
    await meera.does('letItBack', { takenDownId })
    await meera.cannot('openTakenDown', { takenDownId })

    say('Her yes shares nothing. Arjun does that himself.')
    await onlyTheseSee(what, [arjun])
    expect(await onlyLine(arjun, post.id)).toMatchObject({ mayReturn: true })
    await shares(arjun, { postId: post.id }, circle)
    await theWaitGoesBy(place)
    await onlyTheseSee(what, [arjun, meera, ravi])
  },
)

journey(
  'Arjun asks a person whether it may come back',
  { rules: ['30.18', '30.19'], needs: ['planted'] },
  async (all) => {
    const { say, onlyTheseSee, arrives, place } = all
    const { arjun, meera, ravi, circle, post, what } = await aboutHer(all)
    const kamala = await arrives('Kamala')
    place.planted.makesAdmins([kamala.id])
    await kamala.does('startAdmin', { proof: await kamala.proves('close_account') })

    await meera.does('takeDown', { circleId: circle.id, what })
    expect((await kamala.does('seeCases')).items).toEqual([])

    say('Only Arjun can ask, and then Kamala sees that one thing.')
    const { id: takenDownId } = await onlyLine(arjun, post.id)
    const ask = { takenDownId, letsAnAdminSeeIt: true } as const
    await ravi.cannot('askAdminsAboutIt', ask)
    await arjun.does('askAdminsAboutIt', ask)
    const [asked] = (await kamala.does('seeCases')).items
    expect(asked).toMatchObject({ why: 'taken_down', about: null })
    if (!asked) throw new Error('Something should wait')
    const shown = JSON.stringify(await kamala.does('lookAtCase', { caseId: asked.id }))
    expect(shown).toContain('Which bus')
    for (const secret of [arjun.id, arjun.name, meera.name]) expect(shown).not.toContain(secret)

    say('She agrees with the parent, so it stays down.')
    await kamala.does('decideCase', { caseId: asked.id, decision: 'closed', version: asked.version })
    expect(await onlyLine(arjun, post.id)).toMatchObject({ mayReturn: false, admins: 'closed' })
    await onlyTheseSee(what, [arjun])

    say('Meera can still report it, though she doesn’t see it any more.')
    await ravi.cannot('report', { what, category: 'other' })
    await meera.does('report', { what, category: 'other' })
  },
)
