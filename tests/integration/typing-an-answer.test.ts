import type { Circle, Thread, Turn } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createTell } from '../../web/src/flows/tell'
import type { Typed } from '../../web/src/flows/tell-kept'
import { relativeIn, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { createMemoryDrafts } from '../support/drafts'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { arjunStartsACircle, ask, must, QUESTION } from '../support/people'
import { answerTo } from '../support/requests'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

vi.setConfig({ testTimeout: 30_000 })

const ID = '11111111-1111-4111-8111-111111111111'
const LONG_ENOUGH_MS = 1100
const TYPED = { kind: 'text', text: 'We walked to the river.' }

let world: World
let arjun: Call
let circle: Circle
let meera: Someone
let threadId: string

beforeEach(async () => {
  world = await createWorld()
  ;({ arjun, circle } = await arjunStartsACircle(world))
  meera = await relativeIn(world, circle, 'Meera')
  threadId = must(
    await ask(arjun, { circleId: circle.id, tellerId: meera.id, question: QUESTION, withoutJoining: false }),
  ).thread.id
})
afterEach(() => {
  expect(world.problems).toEqual([])
})

const seen = async (call: Call) => must(await send<Thread>(call, 'seeThread', { threadId })).turns
const types = (more: object = {}) => send<Turn>(meera.call, 'reply', { threadId, said: TYPED, sendId: ID, ...more })

it('a typed answer that is sent again under the same id is still one story', async () => {
  const first = await answerTo(world, meera.call, 'reply', { threadId, said: TYPED, sendId: ID })
  expect(first.status).toBe(201)
  const again = await answerTo(world, meera.call, 'reply', { threadId, said: TYPED, sendId: ID })
  expect(again.status).toBe(200)
  await world.settle()
  for (const one of await Promise.all([types(), types()])) expect(one).toMatchObject({ ok: true })
  expect((await seen(meera.call)).map(({ kind, text }) => [kind, text])).toEqual([
    ['question', QUESTION.text],
    ['story', TYPED.text],
  ])
})

it('two tries at the same moment are one story', async () => {
  const [one, other] = await Promise.all([types(), types()])
  expect(must(one).id).toBe(must(other).id)
  expect(await seen(meera.call)).toHaveLength(2)
})

it('other words under the same id change nothing, and a deleted one never comes back by itself', async () => {
  const { id: turnId } = must(await types())
  expect(await types({ said: { kind: 'text', text: 'Something else' } })).toEqual({ ok: false, error: 'already_sent' })
  must(await send(meera.call, 'deleteTurn', { turnId }))
  expect(await types()).toEqual({ ok: false, error: 'not_found' })
  expect(await seen(meera.call)).toHaveLength(1)
})

it('a page from before, which sends no id, still tells and replies', async () => {
  expect(must(await types({ sendId: undefined })).kind).toBe('story')
  await world.settle()
  expect(must(await types({ sendId: undefined })).kind).toBe('reply')
})

it('what was refused can be sent under the same id later', async () => {
  expect(await types({ onlyAsReply: true })).toEqual({ ok: false, error: 'no_story_yet' })
  expect(must(await types()).kind).toBe('story')
})

const tellsWith = (call: Call, phone: Pick<Parameters<typeof createTell>[0], 'drafts' | 'typed'>) =>
  createTell({
    ...{ call, threadId: threadId as never, put: world.put, listen: fakeMicrophone().listen, sound: fakeSound },
    ...phone,
  })

const aPhone = () => ({ drafts: createMemoryDrafts(), typed: createMemoryDrafts<Typed>() })
/** Everything arrives, and her phone never hears of the first answer. */
const losingTheFirst = (): Call => {
  let isLosing = true
  return async (name, input, as) => {
    const answer = await meera.call(name, input, as)
    if (name !== 'reply' || !isLosing) return answer
    isLosing = false
    return { ok: false, error: 'offline' }
  }
}
type Telling = ReturnType<typeof tellsWith>
const records = async (flow: Telling) => {
  await flow.record()
  await new Promise((done) => setTimeout(done, LONG_ENOUGH_MS))
  await flow.stop()
  flow.allowAi(false)
}
const told = async () => (await seen(meera.call)).map(({ kind, text, hasAudio }) => [kind, hasAudio ? 'spoken' : text])

it.each([false, true])(
  'what arrived without her knowing can be deleted and told anew, page opened again: %s',
  async (isAnew) => {
    const phone = aPhone()
    let flow = tellsWith(losingTheFirst(), phone)
    await flow.open()
    flow.write(TYPED.text)
    await flow.send()
    const [, arrived] = await seen(meera.call)
    must(await send(meera.call, 'deleteTurn', { turnId: arrived?.id }))
    if (isAnew) {
      flow = tellsWith(meera.call, phone)
      await flow.open()
    } else {
      await flow.send()
      expect(flow.now()).toMatchObject({ trouble: 'failed', words: TYPED.text })
      expect(await told(), 'nothing goes by itself').toHaveLength(1)
    }
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
    expect(await told()).toEqual([
      ['question', QUESTION.text],
      ['story', TYPED.text],
    ])
    await world.settle()
  },
)

it.each([false, true])(
  'a recording that arrived without her knowing can be told anew too, page opened again: %s',
  async (isAnew) => {
    const phone = aPhone()
    let flow = tellsWith(losingTheFirst(), phone)
    await flow.open()
    await records(flow)
    await flow.send()
    const [, arrived] = await seen(meera.call)
    must(await send(meera.call, 'deleteTurn', { turnId: arrived?.id }))
    if (isAnew) {
      flow = tellsWith(meera.call, phone)
      await flow.open()
      flow.allowAi(false)
    }
    await flow.send()
    expect(flow.now()).toMatchObject({ show: 'sent' })
    expect((await told()).slice(1)).toEqual([['story', 'spoken']])
    await world.settle()
  },
)

it('she types, and then records', async () => {
  const phone = aPhone()
  const flow = tellsWith(losingTheFirst(), phone)
  await flow.open()
  flow.write(TYPED.text)
  await flow.send()
  await records(flow)
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'question', trouble: 'already_sent', recorder: { is: 'recorded' } })
  expect((await told()).slice(1)).toEqual([['story', TYPED.text]])

  // The recording never arrived. Once the first answer is deleted, the page still has it, ready to be sent.
  const [, arrived] = await seen(meera.call)
  must(await send(meera.call, 'deleteTurn', { turnId: arrived?.id }))
  const later = tellsWith(meera.call, phone)
  await later.open()
  expect(later.now()).toMatchObject({ show: 'question', recorder: { is: 'recorded' } })
  later.allowAi(false)
  await later.send()
  expect((await told()).slice(1)).toEqual([['story', 'spoken']])
  await world.settle()
})

it('she types, and then types something longer', async () => {
  const [phone, longer] = [aPhone(), `${TYPED.text} It was June.`]
  const flow = tellsWith(losingTheFirst(), phone)
  await flow.open()
  flow.write(TYPED.text)
  await flow.send()
  flow.write(longer)
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'question', trouble: 'already_sent', words: longer })

  // The longer one never arrived. Opening the page while the short one is there doesn't lose it either.
  const [, arrived] = await seen(meera.call)
  await tellsWith(meera.call, phone).open()
  must(await send(meera.call, 'deleteTurn', { turnId: arrived?.id }))
  const later = tellsWith(meera.call, phone)
  await later.open()
  expect(later.now()).toMatchObject({ show: 'question', words: longer })
  await later.send()
  expect((await told()).slice(1)).toEqual([['story', longer]])
  await world.settle()
})

it('she records, and then types', async () => {
  const flow = tellsWith(losingTheFirst(), aPhone())
  await flow.open()
  await records(flow)
  await flow.send()
  await flow.recordAgain()
  flow.write(TYPED.text)
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'question', trouble: 'already_sent' })
  expect((await told()).slice(1)).toEqual([['story', 'spoken']])
  await world.settle()
})

it('she records, and sends the same recording again', async () => {
  const flow = tellsWith(losingTheFirst(), aPhone())
  await flow.open()
  await records(flow)
  await flow.send()
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'sent' })
  expect((await told()).slice(1)).toEqual([['story', 'spoken']])
  await world.settle()
})

it('she has the page open twice', async () => {
  const [one, other] = [tellsWith(meera.call, aPhone()), tellsWith(meera.call, aPhone())]
  await Promise.all([one.open(), other.open()])
  for (const flow of [one, other]) flow.write(TYPED.text)
  await one.send()
  await world.settle()
  await other.send()
  expect([one.now(), other.now()]).toMatchObject([{ show: 'sent' }, { show: 'question', trouble: 'already_sent' }])
  expect((await told()).slice(1)).toEqual([['story', TYPED.text]])
  await world.settle()
})

it('she types on her phone, the answer is lost, and Arjun reads one story and not two', async () => {
  const phone = { drafts: createMemoryDrafts(), typed: createMemoryDrafts<Typed>() }
  let isLosing = true
  const call: Call = async (name, input, as) => {
    const answer = await meera.call(name, input, as)
    return name === 'reply' && isLosing ? { ok: false, error: 'offline' } : answer
  }
  const flow = tellsWith(call, phone)
  await flow.open()
  flow.write(TYPED.text)
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'question', trouble: 'offline' })
  isLosing = false
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'sent' })
  await world.settle()
  // Nobody asked her about AI, so nothing was made of it.
  expect(await seen(arjun)).toMatchObject([{ kind: 'question' }, { kind: 'story', hasAudio: false }])
  expect((await world.db.query(`select 1 from turn where kind = 'story' and with_ai`)).rows).toEqual([])
})
