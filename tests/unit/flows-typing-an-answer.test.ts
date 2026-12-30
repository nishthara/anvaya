import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTell } from '../../web/src/flows/tell'
import type { Typed } from '../../web/src/flows/tell-kept'
import { createMemoryDrafts } from '../support/drafts'
import { fakeMicrophone, fakeSound, no, yes } from '../support/flows'
import { heldBack, says } from '../support/held-back'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const [arjun, appa] = ['arjun', 'raman'].map((personId) => ({ personId, name: personId }))
const question = { id: 'q1', kind: 'question', author: arjun, text: 'Why?', hasAudio: false }
const story = { id: 's1', kind: 'story', author: appa, text: 'We walked.' }
const thread = (...turns: object[]) => yes({ id: 't1', circleId: 'home', askedBy: arjun, teller: appa, turns })

const phone = () => ({ drafts: createMemoryDrafts(), typed: createMemoryDrafts<Typed>() })

/** Appa has an account, was asked, and opens the page to answer. */
async function opened(answers: object = {}, kept = phone(), slow: Parameters<typeof heldBack>[0] = []) {
  const backend = heldBack(slow, {
    ...{ seeProfile: yes({ id: 'raman' }), seeThread: thread(question), seeCircle: yes({ id: 'home', members: [] }) },
    ...{ seeLimits: yes({ messageSeconds: 60, storySeconds: 300 }), seeConsents: yes({ items: [], next: null }) },
    ...{ startUpload: yes({ audioId: 'a1', uploadUrl: 'https://files.test/a1' }), setConsent: yes({}), agree: yes({}) },
    ...{ reply: yes(story), markHeard: yes({}), ...answers },
  })
  const flow = createTell({
    ...{ call: backend.call, threadId: 't1' as never, put: () => Promise.resolve(true), ...kept },
    ...{ listen: fakeMicrophone().listen, sound: fakeSound },
  })
  await flow.open()
  const sent = () => backend.inputs('reply') as { said: object; sendId?: string }[]
  return { backend, flow, kept, sent }
}
const settles = () => vi.advanceTimersByTimeAsync(0)

describe('somebody types what they were asked', () => {
  it('and sends it without being asked about writing it down', async () => {
    const { backend, flow, sent, kept } = await opened()
    await flow.send()
    expect(sent()).toEqual([])
    flow.write('  We walked. ')
    expect(flow.now()).toMatchObject({ show: 'question', words: '  We walked. ', mayAskAi: true, aiAllowed: null })
    await flow.send()
    expect(sent()).toMatchObject([{ threadId: 't1', said: { kind: 'text', text: 'We walked.' } }])
    expect(backend.times('setConsent')).toBe(0)
    expect(flow.now()).toMatchObject({ show: 'sent', isTyped: true })
    expect(kept.typed.drafts.size).toBe(0)
  })

  it('and it is still there after the page was closed, and not for anybody else', async () => {
    const { flow, kept } = await opened()
    flow.write('We')
    flow.write('We walked.')
    await settles()
    flow.close()
    expect((await opened({}, kept)).flow.now()).toMatchObject({ words: 'We walked.', recorder: { is: 'empty' } })
    const kamala = { personId: 'kamala', name: 'Kamala' }
    const hers = yes({ id: 't1', circleId: 'home', askedBy: arjun, teller: kamala, turns: [question] })
    const other = await opened({ seeProfile: yes({ id: 'kamala' }), seeThread: hers }, kept)
    expect(other.flow.now()).toMatchObject({ show: 'question', words: '' })
  })

  it('and nothing is kept of what they rubbed out', async () => {
    const { flow, kept } = await opened()
    flow.write('We walked.')
    flow.write('')
    await settles()
    expect(kept.typed.drafts.size).toBe(0)
  })

  it('keeps both when they also record, and the recording is what goes', async () => {
    const { flow, sent, kept } = await opened()
    flow.write('We walked.')
    await says(flow)
    expect(flow.now()).toMatchObject({ words: 'We walked.', recorder: { is: 'recorded' } })
    await flow.send()
    expect(sent()).toEqual([])
    flow.allowAi(false)
    await flow.send()
    expect(sent()).toEqual([{ threadId: 't1', onlyAsStory: true, said: { kind: 'audio', audioId: 'a1' } }])
    expect(flow.now()).toMatchObject({ show: 'sent', isTyped: false })
    expect([kept.typed.drafts.size, kept.drafts.drafts.size]).toEqual([0, 0])
  })

  it('and what they typed goes once they have thrown the recording away', async () => {
    const { flow, sent } = await opened()
    flow.write('We walked.')
    await says(flow)
    await flow.recordAgain()
    await flow.send()
    expect(sent()).toMatchObject([{ said: { kind: 'text', text: 'We walked.' } }])
  })

  it('goes under the same id after a lost answer, also when words were changed, and only as their story', async () => {
    const { flow, backend, sent } = await opened({ reply: no('offline') })
    flow.write('We walked.')
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'question', trouble: 'offline', words: 'We walked.' })
    await flow.send()
    flow.write('We walked home.')
    Object.assign(backend.answers, { reply: no('already_sent'), seeThread: thread(question, story) })
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'already_sent', words: 'We walked home.' })
    expect(sent()).toHaveLength(3)
    expect(sent()[0]?.sendId).toMatch(/^[0-9a-f-]{36}$/)
    expect(new Set(sent().map(({ sendId }) => sendId)).size).toBe(1)
    for (const one of sent()) expect(one).toMatchObject({ onlyAsStory: true })
  })

  it('is thrown away when it had arrived before the page was closed', async () => {
    const { flow, kept } = await opened({ reply: no('offline') })
    flow.write('We walked. ')
    await flow.send()
    const later = await opened({ seeThread: thread(question, story) }, kept)
    expect(later.flow.now()).toEqual({ show: 'nothing_to_tell' })
    expect(kept.typed.drafts.size).toBe(0)
  })

  it.each([
    ['the same words', 'We walked.', no('not_found')],
    ['other words', 'We ran.', no('already_sent')],
  ])('can be told anew once they deleted what had arrived: %s', async (_what, words, refused) => {
    const { flow, backend, sent, kept } = await opened({ reply: no('offline') })
    flow.write('We walked.')
    await flow.send()
    backend.answers.reply = refused
    flow.write(words)
    await flow.send()
    // Nothing goes by itself. They press once more.
    expect(flow.now()).toMatchObject({ trouble: 'failed', words, sending: false })
    expect(sent()).toHaveLength(2)
    backend.answers.reply = yes(story)
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
    const [first, second, third] = sent()
    expect(second?.sendId).toBe(first?.sendId)
    expect(third?.sendId).not.toBe(first?.sendId)
    expect(kept.typed.drafts.size).toBe(0)
  })

  it('leads to their story when a recording finds one there', async () => {
    const { flow, backend, kept } = await opened({ reply: no('already_sent') })
    await says(flow)
    flow.allowAi(false)
    backend.answers.seeThread = thread(question, story)
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'already_sent', recorder: { is: 'recorded' } })
    expect(kept.drafts.drafts.size, 'it never arrived, so it stays').toBe(1)
  })

  it('keeps a recording, and doesn’t look for it, when it isn’t open to them', async () => {
    const { flow, backend, kept } = await opened({ reply: no('not_found') })
    await says(flow)
    flow.allowAi(false)
    const looked = backend.times('seeThread')
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'not_open', recorder: { is: 'recorded' } })
    expect([backend.times('seeThread'), kept.drafts.drafts.size]).toEqual([looked, 1])
  })

  it('says that it isn’t open to them, when nothing of it can have arrived', async () => {
    const { flow, sent } = await opened({ reply: no('not_found') })
    flow.write('We walked.')
    await flow.send()
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'not_open', words: 'We walked.' })
    expect(sent()).toHaveLength(2)
  })

  it('leads to their story when that is there, and keeps the other words on the phone', async () => {
    const { flow, backend, kept, sent } = await opened({ reply: no('offline') })
    flow.write('We walked.')
    await flow.send()
    Object.assign(backend.answers, { reply: no('already_sent'), seeThread: thread(question, story) })
    flow.write('We ran.')
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'already_sent', words: 'We ran.' })
    expect([...kept.typed.drafts.values()], 'they never arrived, so they stay').toEqual([{ words: 'We ran.' }])
    expect(new Set(sent().map(({ sendId }) => sendId)).size).toBe(1)
  })

  it('changes nothing when nobody can look whether it is there', async () => {
    const { flow, backend, sent } = await opened({ reply: no('offline') })
    flow.write('We walked.')
    await flow.send()
    Object.assign(backend.answers, { reply: no('not_found'), seeThread: no('offline') })
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'offline', words: 'We walked.' })
    Object.assign(backend.answers, { reply: yes(story), seeThread: thread(question) })
    await flow.send()
    expect(new Set(sent().map(({ sendId }) => sendId)).size).toBe(1)
  })

  it('stays as it was while it waits for their yes to the check', async () => {
    const { flow, backend, sent } = await opened({ reply: no('check_needed') }, phone(), ['agree'])
    flow.write('We walked.')
    await flow.send()
    backend.answers.reply = yes(story)
    const going = flow.agree()
    flow.write('We ran.')
    backend.letGo()
    await going
    expect(sent().map(({ said }) => said)).toEqual([1, 2].map(() => ({ kind: 'text', text: 'We walked.' })))
    expect(flow.now()).toMatchObject({ show: 'sent' })
  })

  it('goes after signing in, but not when it was changed since', async () => {
    const { flow, backend } = await opened({ reply: no('sign_in_required') })
    flow.write('We walked.')
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'signed_out', words: 'We walked.' })
    flow.write('We ran.')
    backend.answers.reply = yes(story)
    await flow.signedIn()
    expect(backend.times('reply')).toBe(1)
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
  })
})
