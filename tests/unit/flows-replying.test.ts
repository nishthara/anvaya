import { afterEach, describe, expect, it, vi } from 'vitest'
import { createReplying, isReadyToReply } from '../../web/src/flows/replying'
import { fakeMicrophone, fakeSound, no, scripted, VOICE, yes } from '../support/flows'

const PHOTO = { kind: 'post' as const, id: 'p1' as never }
const HOME = { id: 'home', name: 'Raman family' }
const SENT = { id: 'r1', text: 'That is the house' }

async function opened(answers: object = {}) {
  const backend = scripted({
    ...{ seeCircles: yes({ items: [HOME, { id: 'other', name: 'Us two' }], next: null }) },
    ...{ seeLimits: yes({ messageSeconds: 60 }), seeReplies: yes({ items: [], next: null }) },
    ...{
      startMedia: yes({ mediaId: 'v1', uploadUrl: 'https://files.test/v1' }),
      finishMedia: yes({ status: 'ready' }),
    },
    ...{ sendReply: yes(SENT), ...answers },
  })
  const put = vi.fn(() => Promise.resolve(true))
  const flow = createReplying({
    ...{ call: backend.call, to: PHOTO, circleId: 'home' as never, put },
    ...{ listen: fakeMicrophone().listen, sound: fakeSound },
  })
  await flow.open()
  const speaks = async () => {
    vi.useFakeTimers()
    await flow.record()
    await vi.advanceTimersByTimeAsync(3000)
    await flow.stop()
    vi.useRealTimers()
  }
  const sent = () => backend.asked.filter(({ name }) => name === 'sendReply').map(({ input }) => input as object)
  return { backend, flow, put, speaks, sent }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('replying to a photo', () => {
  it('says which circle will see it, and goes there only', async () => {
    const { flow, sent } = await opened()
    expect(flow.now()).toMatchObject({ show: 'writing', circle: HOME, words: '', secondsAllowed: 60 })
    flow.write(' That is the house ')
    await flow.send()
    expect(sent()).toEqual([
      expect.objectContaining({
        circleId: 'home',
        to: PHOTO,
        text: 'That is the house',
        recordingId: null,
        mediaIds: [],
      }),
    ])
    expect(flow.now()).toEqual({ show: 'sent', reply: SENT })
  })

  it('sends what they said and what they wrote together', async () => {
    const { flow, speaks, sent, put } = await opened()
    await speaks()
    flow.write('That is the house')
    await flow.send()
    expect(put).toHaveBeenCalledOnce()
    expect(sent()).toEqual([expect.objectContaining({ text: 'That is the house', recordingId: 'v1' })])
  })

  it('goes with a voice alone, and is ready only once there is something', async () => {
    const { flow, speaks, sent } = await opened()
    const isReady = () => {
      const now = flow.now()
      return now.show === 'writing' && isReadyToReply(now)
    }
    expect(isReady()).toBe(false)
    flow.write('   ')
    expect(isReady()).toBe(false)
    await flow.send()
    expect(sent()).toEqual([])
    await speaks()
    expect(isReady()).toBe(true)
    await flow.send()
    expect(sent()).toEqual([expect.objectContaining({ text: null, recordingId: 'v1' })])
  })

  const photo = (name = 'tree.jpg', type = 'image/jpeg') => new File([name], name, { type })
  const files = (flow: Awaited<ReturnType<typeof opened>>['flow']) => {
    const now = flow.now()
    return now.show === 'writing' ? now.files : []
  }

  it('sends photos, films and pages as they were chosen, with a voice and words or alone', async () => {
    const ids = ['v1', 'm1', 'm2', 'm3']
    const { flow, speaks, sent, backend } = await opened()
    Object.defineProperty(backend.answers, 'startMedia', {
      get: () => yes({ mediaId: ids.shift(), uploadUrl: 'https://files.test/up' }),
    })
    await speaks()
    flow.write('That is the house')
    flow.add([photo(), photo('swing.mp4', 'video/mp4')], 'picture')
    flow.add([photo('recipe.jpg')], 'page')
    await flow.send()
    expect(sent()).toEqual([
      expect.objectContaining({ text: 'That is the house', recordingId: 'v1', mediaIds: ['m1', 'm2', 'm3'] }),
    ])
    const kinds = backend.asked.filter(({ name }) => name === 'startMedia').map(({ input }) => input)
    expect(kinds).toMatchObject([{ kind: 'voice' }, { kind: 'picture' }, { kind: 'video' }, { kind: 'page' }])

    const alone = await opened()
    alone.flow.add([photo()], 'picture')
    await alone.flow.send()
    expect(alone.sent()).toEqual([expect.objectContaining({ text: null, recordingId: null, mediaIds: ['v1'] })])
  })

  it('keeps the first nine files, says when a kind can’t be shown, and lets each be taken out', async () => {
    const { flow, sent } = await opened()
    flow.add([photo(), photo('notes.txt', 'text/plain')], 'picture')
    expect(files(flow)).toHaveLength(1)
    expect(flow.now()).toMatchObject({ trouble: 'file_refused' })
    flow.add(
      Array.from({ length: 12 }, (_none, n) => photo(`${String(n)}.jpg`)),
      'picture',
    )
    expect(files(flow)).toHaveLength(9)
    expect(flow.now()).toMatchObject({ trouble: null })
    for (const { key } of files(flow)) flow.remove(key)
    expect(files(flow)).toEqual([])
    await flow.send()
    expect(sent()).toEqual([])
  })

  it('changes none of its photos while it goes, and doesn’t go by itself once one was changed', async () => {
    const { flow, backend, sent } = await opened({ sendReply: no('sign_in_required') })
    flow.add([photo()], 'picture')
    const going = flow.send()
    flow.add([photo('late.jpg')], 'picture')
    for (const { key } of files(flow)) flow.remove(key)
    await going
    expect(files(flow)).toHaveLength(1)
    backend.answers.sendReply = yes(SENT)
    flow.add([photo('late.jpg')], 'picture')
    await flow.signedIn()
    expect(sent()).toHaveLength(1)
  })

  it('goes as the same one when they press again, and the recording goes up once', async () => {
    const { flow, speaks, sent, backend, put } = await opened({ sendReply: no('offline') })
    await speaks()
    await flow.send()
    backend.answers.sendReply = yes(SENT)
    await Promise.all([flow.send(), flow.send()])
    const [first, second, ...more] = sent()
    expect(more).toEqual([])
    expect(second).toEqual(first)
    expect(put).toHaveBeenCalledOnce()
    expect(flow.now().show).toBe('sent')
  })

  it('doesn’t change while it goes', async () => {
    const { flow, sent } = await opened()
    flow.write('Before')
    const going = flow.send()
    flow.write('After')
    flow.recordAgain()
    await going
    expect(sent()).toEqual([expect.objectContaining({ text: 'Before' })])
  })

  it('goes once they have agreed to the check', async () => {
    const { flow, backend, sent } = await opened({ sendReply: no('check_needed'), agree: yes({ done: true }) })
    flow.write('That is the house')
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'writing', trouble: 'check_needed' })
    backend.answers.sendReply = yes(SENT)
    await flow.agree()
    expect(sent()).toHaveLength(2)
    expect(flow.now().show).toBe('sent')
  })

  it('goes by itself after signing in, but not when they changed it since', async () => {
    const { flow, backend, sent } = await opened({ sendReply: no('sign_in_required') })
    flow.write('One')
    await flow.send()
    expect(flow.now()).toMatchObject({ trouble: 'signed_out' })
    backend.answers.sendReply = yes(SENT)
    flow.write('Two')
    await flow.signedIn()
    expect(sent()).toHaveLength(1)
    await flow.send()
    expect(sent().at(-1)).toMatchObject({ text: 'Two' })
  })

  it.each([
    ['offline', 'offline'],
    ['taken_out', 'taken_out'],
    ['too_many_tries', 'enough_today'],
    ['already_sent', 'already_sent'],
    ['not_found', 'not_open'],
    ['storage_full', 'storage_full'],
    ['file_type_refused', 'file_refused'],
    ['file_too_big', 'file_too_big'],
    ['too_long_to_share', 'too_long'],
    ['internal', 'failed'],
  ])('at %s it says %s, and everything is still there', async (error, trouble) => {
    const { flow, speaks } = await opened({ sendReply: no(error) })
    await speaks()
    flow.write('That is the house')
    await flow.send()
    const recorder = { is: 'recorded', recording: VOICE }
    expect(flow.now()).toMatchObject({ show: 'writing', words: 'That is the house', sending: false, trouble, recorder })
  })
})

it.each([
  ['they aren’t in that circle', { seeCircles: yes({ items: [], next: null }) }, 'not_found'],
  ['the photo isn’t there', { seeReplies: no('not_found') }, 'not_found'],
  ['there is no connection', { seeReplies: no('offline') }, 'offline'],
])('there is nothing to write in when %s', async (_when, answers, show) => {
  const { flow } = await opened(answers)
  expect(flow.now()).toEqual({ show })
})
