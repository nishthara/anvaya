import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { calmFamily } from '../support/calm'
import { createChild, removeChild, seeChildren } from '../support/children'
import { leaveCircle, newPerson, PASSWORD, send, setRole, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import {
  bringBack,
  closeAccount,
  closeCircle,
  closePlainly,
  goesForGood,
  seeClosedCircles,
  seeClosure,
} from '../support/closing'
import { asks, says } from '../support/gatherings'
import { everything } from '../support/housekeeping'
import { seeLetter, sendLetter, writeTo, writeToAll } from '../support/letters'
import { allowChild, askParent, parentRequests, twoCircles } from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { appaAnswers, ask, must, QUESTION } from '../support/people'
import { DOUBTFUL, disputedPost, holdBack, onlyCase, openAgain, shutDown, twoAdmins } from '../support/safety'
import { seePost, writes } from '../support/timelines'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })
const HIDDEN = { ok: false, error: 'not_found' }

let family: TwoCircles
beforeEach(async () => {
  family = await twoCircles()
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const closes = ({ call }: Someone = family.arjun, circle = family.circle) =>
  closeCircle(call, circle, circle.name, { password: PASSWORD })

describe('what closing asks for says nothing of what they can’t see yet', () => {
  it('a post, a question and a letter that wait, and one for a child', async () => {
    const calm = await calmFamily()
    const { world, arjun, meera, appa, circle, childId } = calm
    const before = must(await seeClosure(arjun.call, circle))
    expect(before.needs).toBe('yes')
    await writes(meera.call, 'For a child', [circle], { forChildId: childId })
    must(await asks(meera.call, circle, appa, 'For a child?', { forChildId: childId }))
    must(
      await sendLetter(meera.call, circle, {
        to: { personId: arjun.id },
        text: 'Soon',
        sendAs: 'now',
        forChildId: childId,
      }),
    )
    await world.settle()
    expect(must(await seeClosure(arjun.call, circle))).toEqual(before)
    expect(must(await seeClosure(meera.call, circle)).needs).toBe('name_and_proof')
  })

  it('a post that is held, and one that is just being looked at', async () => {
    const { world, arjun, meera, circle } = family
    const letGo = holdBack(family)
    await writes(meera.call, 'Just now', [circle])
    expect(must(await seeClosure(arjun.call, circle)).needs).toBe('yes')
    letGo()
    await world.settle()
    expect(must(await seeClosure(arjun.call, circle)).needs).toBe('name_and_proof')
  })

  it('a held post', async () => {
    const { world, arjun, meera, circle } = family
    await writes(meera.call, `The war ${DOUBTFUL}`, [circle])
    await world.settle()
    expect(must(await seeClosure(arjun.call, circle)).needs).toBe('yes')
  })
})

describe('a private link', () => {
  it('opens nothing and takes no answer once the circle is closed, nor when it is back', async () => {
    const { world, arjun, circle } = family
    must(await arjun.call('addMember', { circleId: circle.id, name: 'Lakshmi', callName: 'Paati', language: 'ta-IN' }))
    const { members } = must(await arjun.call('seeCircle', { circleId: circle.id }))
    const teller = members.find(({ name }) => name === 'Lakshmi')
    const { linkUrl } = must(
      await ask(arjun.call, {
        circleId: circle.id,
        tellerId: teller?.id,
        question: QUESTION,
        withoutJoining: true,
      } as never),
    )
    const phone = world.browser(linkUrl)
    expect((await phone('seeQuestion', {})).ok).toBe(true)
    must(await closes())
    expect((await phone('seeQuestion', {})).ok).toBe(false)
    await expect(appaAnswers(world, linkUrl)).rejects.toThrow()
    must(await bringBack(arjun.call, circle))
    expect((await phone('seeQuestion', {})).ok).toBe(false)
  })
})

describe('an admin', () => {
  it('who opens late leaves the family its days to bring back what they had closed', async () => {
    const { world, arjun, circle } = family
    const { first } = await twoAdmins(world)
    await disputedPost(family)
    const { id } = await onlyCase(first.call)
    must(await closes())
    must(await shutDown(first.call, id, 'circle', 'now'))
    await goesForGood(world)
    must(await openAgain(first.call, id, 'circle'))
    await world.cleanUp()
    expect(await bringBack(arjun.call, circle)).toMatchObject({ ok: true })
  })
})

describe('who has gone', () => {
  it('is nowhere in a circle that they had closed', async () => {
    const { world, meera, cousins, suresh } = family
    must(await setRole(meera.call, cousins, suresh.id, 'core'))
    await writes(meera.call, 'Meera wrote this', [cousins])
    must(await asks(meera.call, cousins, suresh, 'Meera asked this'))
    must(await writeToAll(meera.call, cousins, 'Meera to all'))
    await world.settle()
    must(await closes(meera, cousins))
    must(await closeAccount(meera.call, { password: PASSWORD }))
    await world.settle()
    const left = JSON.stringify(await everything(world))
    for (const gone of ['Meera wrote this', 'Meera asked this', 'Meera to all', 'meera@'])
      expect(left).not.toContain(gone)
    must(await bringBack(suresh.call, cousins))
    const { members } = must(await suresh.call('seeCircle', { circleId: cousins.id }))
    expect(JSON.stringify(members)).not.toContain(meera.id)
  })
})

describe('a letter that has landed', () => {
  it('stays with both when its circle is closed, and when that is deleted', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { id } = must(await writeTo(meera.call, circle, appa, 'Only between us'))
    await world.settle()
    for (const goes of [() => closes(arjun), () => goesForGood(world)]) {
      await goes()
      for (const one of [meera, appa]) expect(must(await seeLetter(one.call, id)).text).toBe('Only between us')
    }
  })
})

describe('while it is closed', () => {
  it('whatever is in it can’t be reached or changed by anybody', async () => {
    const { world, arjun, meera, appa, circle } = family
    const { thread } = must(await asks(arjun.call, circle, appa, 'Who sang?'))
    const told = await says(appa.call, thread.id, 'Paati sang.')
    const all = must(await writeToAll(meera.call, circle, 'To all'))
    const post = await writes(meera.call, 'A post', [circle])
    await world.settle()
    must(await closes())
    for (const one of [arjun, meera, appa]) {
      const { call } = one
      const c = { circleId: circle.id }
      const t = { threadId: thread.id }
      const tries: [string, object][] = [
        ['seeCircle', c],
        ['seeMembers', c],
        ['seeThreads', c],
        ['seeThread', t],
        ['seeGathering', t],
        ['seeReadings', c],
        ['seeVoices', c],
        ['seeCircleTimeline', c],
        ['seeCircleChildren', c],
        ['seeInvitations', c],
        ['reply', { ...t, said: { kind: 'text', text: 'Late' } }],
        ['leaveGathering', t],
        ['deleteTurn', { turnId: told.id }],
        ['handOver', { ...t, tellerId: meera.id }],
        ['confirmSpeaker', { turnId: told.id }],
        ['seeShow', { turnId: told.id }],
        ['changeCircle', { ...c, name: 'Other' }],
        ['leaveCircle', c],
        [
          'invite',
          { ...c, email: 'diya@example.com', who: { kind: 'new', name: 'Diya', callName: 'Diya', language: 'ta-IN' } },
        ],
      ]
      for (const [name, input] of tries) {
        const answer = await send<unknown>(call, name, input)
        if (name === 'deleteTurn' && one === appa)
          expect(answer).toMatchObject({ ok: true }) // One's own words can always go.
        else expect([name, answer.ok]).toEqual([name, false])
      }
      expect(await writeTo(call, circle, one === appa ? meera : appa, 'Late')).toEqual(HIDDEN)
      if (one !== meera) {
        expect(await seePost(call, post)).toEqual(HIDDEN)
        expect(await seeLetter(call, all.id)).toEqual(HIDDEN)
      }
    }
  })

  it('no AI is paid for it any more', async () => {
    const { world, arjun, appa, meera, circle } = family
    const { thread } = must(await asks(arjun.call, circle, appa, 'Who sang?'))
    await says(appa.call, thread.id, 'Paati sang.')
    await writes(meera.call, 'A post', [circle])
    const before = world.ai.calls.length
    must(await closes())
    await world.settle()
    expect(world.ai.calls.slice(before)).toEqual([])
  })

  it('a parent who was asked hears nothing of it by name', async () => {
    const { arjun, meera, circle, child } = family
    must(await allowChild(meera.call, child.id, circle))
    must(await askParent(meera.call, child.id, arjun))
    must(await closes(arjun))
    expect(JSON.stringify(must(await parentRequests(arjun.call)))).not.toContain(circle.name)
  })

  it('a removed child is nowhere when it is back', async () => {
    const { world, arjun, meera, circle } = family
    const { id } = must(await createChild(meera.call, circle, { name: 'Zuzu', ageBand: '4-6', iAmTheirGuardian: true }))
    await writes(meera.call, 'A tooth', [circle], { forChildId: id })
    must(await closes(arjun))
    must(await removeChild(meera.call, id))
    must(await bringBack(arjun.call, circle))
    await world.settle()
    expect(JSON.stringify(await everything(world))).not.toContain('Zuzu')
  })
})

describe('coming back', () => {
  it('it goes for good with the account of the only one who ran it, because nobody else could bring it back', async () => {
    const { world, arjun, meera, appa, circle } = family
    must(await setRole(arjun.call, circle, meera.id, 'member'))
    await writes(appa.call, 'Appa wrote', [circle])
    await world.settle()
    const open = await closeAccount(arjun.call, { password: PASSWORD })
    expect(open).toEqual({ ok: false, error: 'last_core_member' })
    must(await closes())
    must(await closeAccount(arjun.call, { password: PASSWORD }))
    expect(await bringBack(appa.call, circle)).toEqual(HIDDEN)
  })

  it('many times in a row changes nobody’s role, and brings nobody back who left between', async () => {
    const { arjun, meera, appa, circle } = family
    for (let round = 0; round < 3; round += 1) {
      must(await closePlainly(round % 2 ? arjun.call : meera.call, circle))
      must(await bringBack(round % 2 ? meera.call : arjun.call, circle))
      if (round === 0) must(await leaveCircle(appa.call, circle))
    }
    const { members } = must(await arjun.call('seeCircle', { circleId: circle.id }))
    expect(members.map(({ name, role }) => [name, role]).sort()).toEqual([
      ['Arjun', 'core'],
      ['Meera', 'core'],
    ])
  })

  it('a profile made there and used nowhere stays with its parent while the family can still bring it back', async () => {
    const { arjun, meera } = family
    must(await closes(arjun))
    expect(must(await seeChildren(meera.call)).items).toHaveLength(1)
    const kamala = await newPerson(family.world, 'Kamala')
    must(await startAlone(kamala.call, 'Raman family'))
    expect(must(await seeClosedCircles(kamala.call)).items).toEqual([])
  })
})
