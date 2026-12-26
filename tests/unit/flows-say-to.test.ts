import { describe, expect, it, vi } from 'vitest'
import { createSayTo } from '../../web/src/flows/say-to'
import { fakeMicrophone, fakeSound, no, scripted, yes } from '../support/flows'

const [arjun, appa] = ['arjun', 'raman'].map((personId) => ({ personId, name: personId }))
const story = { id: 's1', kind: 'story', author: appa, text: null, speakerConfirmed: true }
const question = { id: 'q1', kind: 'question', author: arjun, text: 'Why?' }
const THREAD = { id: 't1', circleId: 'home', askedBy: arjun, teller: appa, turns: [question, story] }
const mine = { id: 'r1', kind: 'reply', author: arjun, text: 'Thank you, Appa' }

async function opened(answers: object = {}, { me = 'arjun', joined = true, thread = THREAD } = {}) {
  const members = [
    { id: 'arjun', name: 'Arjun', role: 'core', joined: true },
    { id: 'raman', name: 'Raman', role: 'member', joined },
  ]
  const backend = scripted({
    ...{ seeProfile: yes({ id: me }), seeThread: yes(thread), seeCircle: yes({ id: 'home', members }) },
    ...{ seeLimits: yes({ messageSeconds: 60, storySeconds: 300 }), seeConsents: yes({ items: [], next: null }) },
    ...{ startUpload: yes({ audioId: 'a1', uploadUrl: 'https://files.test/a1' }), reply: yes(mine), ...answers },
  })
  const flow = createSayTo({
    ...{ call: backend.call, threadId: 't1' as never, put: () => Promise.resolve(true) },
    ...{ listen: fakeMicrophone().listen, sound: fakeSound },
  })
  await flow.open()
  return { backend, flow }
}

describe('a word only to one person', () => {
  it('goes from whoever asked to whoever told it, and the other way round', async () => {
    const { flow, backend } = await opened()
    expect(flow.now()).toMatchObject({ show: 'writing', to: appa, hasJoined: true, mayInvite: false })
    flow.write(' Thank you, Appa ')
    await flow.send()
    const said = { kind: 'text', text: 'Thank you, Appa' }
    expect(backend.asked).toContainEqual({ name: 'reply', input: { threadId: 't1', said, onlyAsReply: true } })
    expect(flow.now()).toMatchObject({ show: 'sent', to: appa, threadId: 't1', check: null })

    const his = await opened({}, { me: 'raman' })
    expect(his.flow.now()).toMatchObject({ show: 'writing', to: arjun })
  })

  it('says when they can hear it only after joining, and offers whoever runs the circle to invite them', async () => {
    const { flow } = await opened({}, { joined: false })
    expect(flow.now()).toMatchObject({ show: 'writing', hasJoined: false, mayInvite: true })
    flow.write('Thank you')
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent', hasJoined: false, mayInvite: true })
  })

  it.each([
    ['somebody else asks', { me: 'meera' }],
    ['nobody has told anything', { thread: { ...THREAD, turns: [question] } }],
    [
      'they haven’t said yet that it is that voice',
      { thread: { ...THREAD, turns: [question, { ...story, speakerConfirmed: false }] } },
    ],
    ['it is a side, which nobody asked for', { thread: { ...THREAD, teller: arjun, turns: [story] } }],
  ])('isn’t there while %s', async (_why, how) => {
    const { flow } = await opened({}, how)
    expect(flow.now()).toEqual({ show: 'not_found' })
  })

  it('spoken, it needs a yes or no to AI first, and one recording goes once', async () => {
    vi.useFakeTimers()
    const { flow, backend } = await opened({ setConsent: yes({ done: true }) })
    await flow.record()
    await vi.advanceTimersByTimeAsync(3000)
    await flow.stop()
    vi.useRealTimers()
    await flow.send()
    expect(backend.times('reply')).toBe(0)
    flow.allowAi(false)
    await Promise.all([flow.send(), flow.send()])
    expect(backend.asked.filter(({ name }) => name === 'reply')).toEqual([
      { name: 'reply', input: { threadId: 't1', said: { kind: 'audio', audioId: 'a1' }, onlyAsReply: true } },
    ])
  })

  it.each([
    ['still_working', 'being_checked'],
    ['said_not_them', 'said_not_them'],
    ['you_blocked_them', 'you_blocked_them'],
    ['sign_in_required', 'signed_out'],
    ['internal', 'failed'],
  ])('at %s it says %s, and what they wrote is still there', async (error, trouble) => {
    const { flow } = await opened({ reply: no(error) })
    flow.write('Thank you')
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'writing', words: 'Thank you', sending: false, trouble })
  })

  it('that arrived although the answer got lost isn’t sent twice', async () => {
    const { flow, backend } = await opened({ reply: no('offline') })
    flow.write('Thank you, Appa')
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'writing', trouble: 'offline' })
    backend.answers.seeThread = yes({ ...THREAD, turns: [question, story, mine] })
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
    expect(backend.times('reply')).toBe(1)
  })

  it('goes again only once somebody could look whether it is there', async () => {
    const { flow, backend } = await opened({ reply: no('offline') })
    flow.write('Thank you, Appa')
    await flow.send()
    backend.answers.reply = yes(mine)
    backend.answers.seeThread = no('offline')
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'writing', sending: false, trouble: 'offline' })
    expect(backend.times('reply')).toBe(1)
    backend.answers.seeThread = yes(THREAD)
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
    expect(backend.times('reply')).toBe(2)
  })

  it('that says the same as one from before is a new one', async () => {
    const thread = { ...THREAD, turns: [question, story, mine] }
    const { flow, backend } = await opened({ reply: no('offline') }, { thread })
    flow.write('Thank you, Appa')
    await flow.send()
    await flow.send()
    expect(backend.times('reply')).toBe(2)
  })

  it('asks once for the agreement, and then goes by itself', async () => {
    const { flow, backend } = await opened({ reply: no('check_needed'), agree: yes({ done: true }) })
    flow.write('Thank you')
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'check_needed' })
    backend.answers.reply = yes(mine)
    await flow.agree()
    expect(flow.now()).toMatchObject({ show: 'sent' })
  })
})
