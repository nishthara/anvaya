import { expect } from 'vitest'
import { posts, theRamans, theWaitGoesBy } from './support/doings'
import { journey } from './support/journey'

const KUTTIMA = { name: 'Kuttima', ageBand: '4-6', iAmTheirGuardian: true } as const

journey(
  'Meera looks after Kuttima alone, and somebody in the family says whose child it is',
  { rules: ['30.23', '30.25', '30.26'], needs: ['time', 'planted'] },
  async (all) => {
    const { say, place, phone, arrives, onlyTheseSee } = all
    const { arjun, meera, ravi, nila, circle } = await theRamans(all)
    await arjun.does('changeMember', { circleId: circle.id, personId: meera.id, role: 'core' })
    const child = await meera.does('createChild', { circleId: circle.id, ...KUTTIMA })
    const here = { childId: child.id, circleId: circle.id }
    const parentIs = async () => (await meera.does('seeChildCircles', { childId: child.id })).items[0]?.parentIs

    say('She says yes to the family. Until somebody there has said that she is the parent, only she sees the child.')
    await meera.does('allowChild', here)
    const post = await posts(meera, 'I drew a mango', [circle], { forChildId: child.id })
    await theWaitGoesBy(place)
    await onlyTheseSee({ kind: 'post', id: post.id }, [meera])
    expect((await ravi.does('seeCircleChildren', { circleId: circle.id })).items).toEqual([])
    expect(await parentIs()).toBe('to_ask')

    say('She asks Ravi. Nobody can ask for her, and nobody can answer for him.')
    for (const somebody of [arjun, nila]) await somebody.cannot('askWhoseChild', { ...here, personId: ravi.id })
    await meera.cannot('askWhoseChild', { ...here, personId: nila.id })
    await meera.does('askWhoseChild', { ...here, personId: ravi.id })
    await phone().cannot('seeWhoseChild', {}, 'sign_in_required')
    const { items } = await ravi.does('seeWhoseChild')
    expect(items).toMatchObject([{ child: 'Kuttima', circle: { id: circle.id }, askedBy: { name: 'Meera' } }])
    const questionId = items[0]?.id ?? crypto.randomUUID()
    for (const somebody of [arjun, meera, nila]) {
      await somebody.cannot('answerWhoseChild', { questionId, isTheirs: true })
    }

    say('He isn’t sure, and says no. She only reads that he was asked, and a yes from Arjun changes nothing any more.')
    await ravi.does('answerWhoseChild', { questionId, isTheirs: false })
    expect(await parentIs()).toBe('asked')
    await meera.does('askWhoseChild', { ...here, personId: arjun.id })
    for (const { id } of (await arjun.does('seeWhoseChild')).items) {
      await arjun.does('answerWhoseChild', { questionId: id, isTheirs: true })
    }
    expect(await parentIs()).toBe('asked')
    await onlyTheseSee({ kind: 'post', id: post.id }, [meera])

    say(
      'After a week an admin reads that there is a doubt, and whose only with a reason. She asks around, and lets the child be seen.',
    )
    await place.daysPass(7)
    const lakshmi = await arrives('Lakshmi')
    place.planted.makesAdmins([lakshmi.id])
    await lakshmi.does('startAdmin', { proof: await lakshmi.proves('close_account') })
    const [doubt, ...others] = (await lakshmi.does('seeDoubts')).items
    if (!doubt || others.length > 0) throw new Error('Exactly one doubt should wait')
    for (const secret of ['Kuttima', meera.id, ravi.id, circle.id]) expect(JSON.stringify(doubt)).not.toContain(secret)
    const [about, decision] = [{ doubtId: doubt.id }, { decision: 'open', version: doubt.version } as const]
    const { people } = await lakshmi.does('askWhoseDoubt', { ...about, because: 'child_in_danger' })
    expect(people.map(({ as, personId }) => [as, personId])).toEqual([
      ['says_parent', meera.id],
      ['said_no', ravi.id],
    ])
    for (const somebody of [meera, ravi]) {
      await somebody.cannot('seeDoubts', {})
      await somebody.cannot('askWhoseDoubt', { ...about, because: 'child_in_danger' })
      await somebody.cannot('decideDoubt', { ...about, ...decision })
    }
    await lakshmi.does('decideDoubt', { ...about, ...decision })
    await onlyTheseSee({ kind: 'post', id: post.id }, [arjun, meera, ravi])
    expect(await parentIs()).toBe('known')
  },
)
