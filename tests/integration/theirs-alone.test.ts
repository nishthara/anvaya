import { readdirSync, readFileSync } from 'node:fs'
import type { Circle, MemoryId, ThreadId } from '@anvaya/shared'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createAsk } from '../../web/src/flows/ask'
import { createChangingMemory } from '../../web/src/flows/changing-memory'
import { createMyVoice } from '../../web/src/flows/my-voice'
import { createNewMemory } from '../../web/src/flows/new-memory'
import { createOverheard } from '../../web/src/flows/overheard'
import { createPosting } from '../../web/src/flows/posting'
import { createPuttingIn } from '../../web/src/flows/putting-in'
import { createReplying } from '../../web/src/flows/replying'
import { createReport } from '../../web/src/flows/report'
import { createSayTo } from '../../web/src/flows/say-to'
import { createSide } from '../../web/src/flows/side'
import { createTell } from '../../web/src/flows/tell'
import { theirsAlone } from '../../web/src/flows/theirs'
import type { Screen } from '../../web/src/flows/theirs'
import { createThing } from '../../web/src/flows/thing'
import { createWhoIsHere } from '../../web/src/flows/who-is-here'
import type { Draft, DraftStore } from '../../web/src/recording/outbox'
import { PASSWORD, relativeIn, send } from '../support/circles'
import { createMemoryDrafts } from '../support/drafts'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { arjunStartsACircle, ARJUN, ask, must, QUESTION } from '../support/people'
import { createMemory } from '../support/memories'
import { createPost } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })

const WORDS = 'I have not said this to anybody yet.'
const MEERA: { email: string; password: string } = { email: 'meera@example.com', password: PASSWORD }
const LONG_ENOUGH_MS = 1100
const FLOWS = new URL('../../web/src/flows/', import.meta.url)

let world: World
let arjun: Call
let circle: Circle
let storyIn: ThreadId
let askedOfArjun: ThreadId
let postId: string
let memoryId: string

beforeAll(async () => {
  world = await createWorld()
  ;({ arjun, circle } = await arjunStartsACircle(world))
  const meera = await relativeIn(world, circle, 'Meera')
  const asks = async (call: Call, tellerId: string) => {
    const question = { circleId: circle.id, tellerId, question: QUESTION, withoutJoining: false }
    return must(await ask(call, question)).thread.id
  }
  storyIn = await asks(arjun, meera.id)
  const told = must(await send<{ id: string }>(meera.call, 'reply', { threadId: storyIn, said: typed('Mangoes.') }))
  await world.settle()
  must(await send(arjun, 'confirmSpeaker', { turnId: told.id }))
  askedOfArjun = await asks(meera.call, must(await arjun('seeProfile', {})).id)
  postId = must(await createPost(arjun, { text: 'Hello', circleIds: [circle.id] })).id
  memoryId = must(await createMemory(arjun, { title: 'The beach' })).id
  await world.settle()
})
const typed = (text: string) => ({ kind: 'text', text })

const needs = () => ({ put: world.put, listen: fakeMicrophone().listen, sound: fakeSound })
function drafts(): DraftStore {
  const kept = new Map<string, Draft>()
  return {
    save(key, draft) {
      kept.set(key, draft)
      return Promise.resolve()
    },
    load: (key) => Promise.resolve(kept.get(key) ?? null),
    remove(key) {
      kept.delete(key)
      return Promise.resolve()
    },
  }
}

async function records(flow: { record: () => Promise<void>; stop: () => Promise<void> }) {
  await flow.record()
  await new Promise((done) => setTimeout(done, LONG_ENOUGH_MS))
  await flow.stop()
}

type Made = Screen<unknown>
/** One line for each file in `web/src/flows` where somebody types or records something. `sends` is all that could send it. */
interface Row<F extends Made> {
  make: (call: Call) => F
  begins: (flow: F) => unknown
  sends: (flow: F) => Promise<unknown>
}
const row = <F extends Made>(one: Row<F>) => one as unknown as Row<Made>

const WITH_DRAFTS: Record<string, () => Row<Made>> = {
  'side.ts': () =>
    row({
      make: (call) => createSide({ call, threadId: storyIn, ...needs() }),
      begins: (flow) => {
        flow.write(WORDS)
      },
      sends: (flow) => flow.sendHere(),
    }),
  'say-to.ts': () =>
    row({
      make: (call) => createSayTo({ call, threadId: storyIn, ...needs() }),
      begins: (flow) => {
        flow.write(WORDS)
      },
      sends: (flow) => flow.send(),
    }),
  'replying.ts': () =>
    row({
      make: (call) => createReplying({ call, to: { kind: 'post', id: postId }, circleId: circle.id, ...needs() }),
      begins: (flow) => {
        flow.write(WORDS)
      },
      sends: (flow) => flow.send(),
    }),
  'posting.ts': () =>
    row({
      make: (call) => createPosting({ call, start: { circleId: circle.id }, ...needs() }),
      begins: (flow) => {
        flow.write(WORDS)
      },
      sends: (flow) => flow.send(),
    }),
  'new-memory.ts': () =>
    row({
      make: (call) => createNewMemory({ call, put: world.put }),
      begins: (flow) => {
        flow.call(WORDS)
        flow.write(WORDS)
      },
      sends: (flow) => flow.keep(),
    }),
  'changing-memory.ts': () =>
    row({
      make: (call) => createChangingMemory({ call, put: world.put, memoryId: memoryId as MemoryId }),
      begins: (flow) => {
        flow.write(WORDS)
      },
      sends: (flow) => flow.save(),
    }),
  'putting-in.ts': () =>
    row({
      make: (call) => createPuttingIn(call, { kind: 'post', id: postId }),
      begins: (flow) => {
        flow.call(WORDS)
      },
      sends: (flow) => flow.asNew(),
    }),
  'ask.ts': () =>
    row({
      make: (call) => createAsk({ call, start: { circleId: circle.id }, ...needs() }),
      begins: (flow) => {
        flow.write(WORDS)
      },
      sends: (flow) => flow.send(),
    }),
  'tell.ts': () => {
    const kept = drafts()
    return row({
      make: (call) =>
        createTell({ call, threadId: askedOfArjun, drafts: kept, typed: createMemoryDrafts(), ...needs() }),
      begins: (flow) => records(flow),
      sends: (flow) => flow.send(),
    })
  },
  'my-voice.ts': () =>
    row({
      make: (call) => createMyVoice({ call, ...needs(), asSample: () => Promise.reject(new Error('Not needed')) }),
      begins: (flow) => records(flow),
      sends: (flow) => flow.lend(),
    }),
  'thing.ts': () =>
    row({
      make: (call) => createThing(call, { kind: 'post', id: postId } as never),
      begins: (flow) => {
        flow.beginChange()
        flow.write({ text: WORDS })
      },
      sends: (flow) => flow.saveChange(),
    }),
  // Nothing is typed there, but what somebody reported is for nobody else either.
  'report.ts': () =>
    row({
      make: (call) => createReport(call, { kind: 'post', id: postId } as never),
      begins: () => undefined,
      sends: (flow) => flow.takeBack(),
    }),
}

/** One phone, as the app has it: every request says to it who is here. */
async function onePhone() {
  const overheard = createOverheard()
  const here = createWhoIsHere(overheard)
  const sent: string[] = []
  const browser = world.browser()
  const plain = ((name, input) => {
    if (!name.startsWith('see')) sent.push(name)
    return browser(name, input)
  }) as Call
  const call = here.listenIn(overheard.listenIn(plain))
  const comesIn = async ({ email, password }: typeof MEERA) => must(await call('signIn', { email, password }))
  await comesIn(ARJUN)
  return { call, here, sent, comesIn }
}
const open = async (flow: Made) => {
  await flow.open?.()
  await vi.waitFor(() => {
    expect(JSON.stringify(flow.now())).not.toContain('"loading"')
  })
}
/** Blobs show nothing in JSON, so a recording is looked for by its own name. */
const holds = (flow: Made) => /I have not said|"is":"recorded"|"reported"/.test(JSON.stringify(flow.now()))

describe('what somebody began to say belongs to them alone', () => {
  const start = async (file: string) => {
    const one = WITH_DRAFTS[file]?.()
    if (!one) throw new Error(`Nothing is said about ${file}`)
    const phone = await onePhone()
    const flow = theirsAlone<unknown, Made>({ call: phone.call, here: phone.here, make: one.make })
    await open(flow)
    await one.begins(flow)
    if (file !== 'report.ts') expect(holds(flow)).toBe(true)
    return { ...phone, one, flow }
  }

  it.each(Object.keys(WITH_DRAFTS))('%s: somebody else finds an empty page, and sends nothing of it', async (file) => {
    const { one, flow, sent, comesIn } = await start(file)
    const shown: boolean[] = []
    flow.watch(() => shown.push(holds(flow)))
    await comesIn(MEERA)
    await open(flow)
    sent.length = 0
    await one.sends(flow)
    expect([shown.includes(true), holds(flow), sent]).toEqual([false, false, []])
    flow.close?.()
  })

  it.each(Object.keys(WITH_DRAFTS).filter((file) => file !== 'report.ts'))(
    '%s: whoever began it finds it again after signing in',
    async (file) => {
      const { flow, comesIn } = await start(file)
      await comesIn(ARJUN)
      expect(holds(flow)).toBe(true)
      flow.close?.()
    },
  )

  it('a page that never asked who is here is empty too, once somebody comes in', async () => {
    const phone = await onePhone()
    // Opened anew: his session is still good, and then it ends.
    const overheard = createOverheard()
    const here = createWhoIsHere(overheard)
    const call = here.listenIn(overheard.listenIn(phone.call))
    const flow = theirsAlone({ call, here, make: (their) => createNewMemory({ call: their, put: world.put }) })
    flow.watch(() => undefined)
    flow.write(WORDS)
    must(await call('signIn', { email: MEERA.email, password: MEERA.password }))
    expect(holds(flow)).toBe(false)
  })

  it('nothing is sent while somebody else may be coming in', async () => {
    const { one, flow, sent, comesIn } = await start('side.ts')
    sent.length = 0
    const comes = comesIn(MEERA)
    await Promise.all([one.sends(flow), comes])
    expect(sent).toEqual(['signIn'])
    flow.close?.()
  })
})

describe('no flow is left out', () => {
  const read = (file: string) => readFileSync(new URL(file, FLOWS), 'utf8')

  it('every flow where somebody types or records is in the table above', () => {
    const typedInto = readdirSync(FLOWS)
      .filter((file) => file.endsWith('.ts'))
      .filter((file) => /^ {4,6}(write|record)\b[(:]/m.test(read(file)) || /^ {2}(write|record): \(/m.test(read(file)))
    // The answer from a private link is its holder's, whoever is signed in. The others are parts of flows in the table,
    // ask-state.ts and posting-flow.ts hold only their types, and in-message.ts holds nothing: it reads what a flow holds.
    const others = ['answer.ts', 'ask-state.ts', 'change-draft.ts', 'in-message.ts', 'posting-flow.ts', 'saying.ts']
    expect(typedInto.filter((file) => !(file in WITH_DRAFTS) && !others.includes(file))).toEqual([])
  })

  it('only coming in, and a private link, go on when somebody else is here', () => {
    const anybodys = [...read('hooks.ts').matchAll(/(use\w+) = [^\n]*=>\s*useAnybodys\(/g)].map(([, name]) => name)
    const comingIn = ['useSignIn', 'useSignUp', 'useForgotten', 'useRecovery', 'useNewPassword', 'useAnswer', 'useJoin']
    expect(anybodys).toEqual(comingIn)
    expect(read('hooks.ts').match(/useMade\b/g)).toHaveLength(3)
    // With the `call` that `useFlow` gives. The one of the module would go on for whoever comes next.
    expect(read('hooks.ts')).not.toMatch(/useFlow\(\(\) =>\s*create/)
  })
})
