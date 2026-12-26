import { describe, expect, it } from 'vitest'
import { createGathering } from '../../web/src/flows/gathering'
import { fakeSound, scripted, yes } from '../support/flows'

const [arjun, appa, somebody] = ['arjun', 'raman', 'somebody'].map((personId) => ({ personId, name: personId }))
const turn = (id: string, kind: string, more = {}) => ({
  ...{ id, kind, text: id, author: somebody, hasAudio: false, understanding: null },
  ...more,
})
const told = { hasAudio: true, text: null, speakerConfirmed: true }
const first = {
  ...{ id: 't1', circleId: 'home', askedBy: arjun, teller: appa },
  turns: [turn('q1', 'question'), turn('s1', 'story', told)],
}
const side = { ...first, id: 't2', sideOf: 't1' }
const gathering = (threads: unknown[]) =>
  yes({ id: 'g', circleId: 'home', threads, waitingFor: [], startedFrom: null, ledTo: [] })

describe('deleting what one told', () => {
  function open(answers: object) {
    const backend = scripted({
      ...{ seeProfile: yes({ id: 'arjun', name: 'Arjun', language: 'en-IN' }), markHeard: yes({ done: true }) },
      ...{ seeCircle: yes({ id: 'home', members: [] }), seeNews: yes({ items: [], next: null }), ...answers },
    })
    const flow = createGathering({ call: backend.call, threadId: 't1' as never, sound: () => fakeSound() })
    const seen = () => {
      const now = flow.now()
      if (now.show !== 'ready') throw new Error(`It shows ${now.show}`)
      return now.data
    }
    return { backend, flow, seen }
  }

  it('whoever told it can delete it, and nobody else', async () => {
    const reply = turn('r1', 'reply', { author: arjun })
    const theirs = {
      ...first,
      turns: [turn('q1', 'question', { author: arjun }), turn('s1', 'story', { ...told, author: appa }), reply],
    }
    const deleteTurn = yes({ done: true })
    const { backend, flow, seen } = open({ seeGathering: gathering([theirs]), deleteTurn })
    await flow.open()
    expect(seen().parts[0]?.mine).toEqual(['r1'])
    await flow.deleteTurn('s1' as never)
    expect(backend.times('deleteTurn')).toBe(0)
    backend.answers.seeGathering = gathering([{ ...theirs, turns: theirs.turns.slice(0, 2) }])
    await flow.deleteTurn('r1' as never)
    expect(backend.asked).toContainEqual({ name: 'deleteTurn', input: { turnId: 'r1' } })
    expect(seen()).toMatchObject({ doing: { is: 'deleted', isAll: false }, parts: [{ replies: [], mine: [] }] })
    flow.close()
  })

  it('a deleted side was all of its own page, so that isn’t asked for again', async () => {
    const mine = {
      ...side,
      id: 't1',
      turns: [turn('s2', 'story', { ...told, author: arjun })],
    }
    const { backend, flow, seen } = open({
      seeGathering: gathering([{ ...first, id: 't0' }, mine]),
      deleteTurn: yes({ done: true }),
    })
    await flow.open()
    const looked = backend.times('seeGathering')
    await flow.deleteTurn('s2' as never)
    expect(seen().doing).toEqual({ is: 'deleted', isAll: true })
    expect(backend.times('seeGathering')).toBe(looked)
  })

  it('without a connection it stays, and says so', async () => {
    const mine = {
      ...first,
      turns: [turn('q1', 'question'), turn('s1', 'story', { ...told, author: arjun })],
    }
    const { flow, seen } = open({ seeGathering: gathering([mine]) })
    await flow.open()
    await flow.deleteTurn('s1' as never)
    expect(seen().doing).toEqual({ is: 'refused', why: 'offline' })
    flow.close()
  })
})
