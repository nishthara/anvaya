import type { Circle, ThreadId } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createSayTo } from '../../web/src/flows/say-to'
import { relativeIn, send } from '../support/circles'
import type { Someone } from '../support/circles'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { arjunStartsACircle, ask, must, QUESTION } from '../support/people'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

vi.setConfig({ testTimeout: 30_000 })

const WORDS = 'I never told anybody, so please keep this between us.'

describe('a word that only one person hears', () => {
  let world: World
  let arjun: Call
  let circle: Circle
  let paati: Someone
  let meera: Someone
  let threadId: ThreadId

  beforeEach(async () => {
    world = await createWorld()
    ;({ arjun, circle } = await arjunStartsACircle(world))
    paati = await relativeIn(world, circle, 'Paati')
    meera = await relativeIn(world, circle, 'Meera')
    const asked = { circleId: circle.id, tellerId: paati.id, question: QUESTION, withoutJoining: false }
    threadId = must(await ask(arjun, asked)).thread.id
    await tells('We hid under the mango tree.')
    await arjunConfirms()
  })
  afterEach(() => {
    expect(world.problems).toEqual([])
  })

  const tells = async (text: string) => {
    must(await send(paati.call, 'reply', { threadId, said: { kind: 'text', text } }))
    await world.settle()
  }
  const turnsFor = async (call: Call) => {
    const seen = await call('seeThread', { threadId })
    return seen.ok ? seen.data.turns : []
  }
  async function arjunConfirms() {
    const story = (await turnsFor(arjun)).find(({ kind }) => kind === 'story')
    if (story) must(await arjun('confirmSpeaker', { turnId: story.id }))
  }
  async function opens(call: Call) {
    const put = () => Promise.resolve(true)
    const flow = createSayTo({ call, threadId, put, listen: fakeMicrophone().listen, sound: fakeSound })
    await flow.open()
    return flow
  }

  it('stays between the two while the story is there', async () => {
    const page = await opens(paati.call)
    page.write(WORDS)
    await page.send()
    expect(page.now().show).toBe('sent')
    await world.settle()
    expect(JSON.stringify(await turnsFor(arjun))).toContain(WORDS)
    expect(JSON.stringify(await turnsFor(meera.call))).not.toContain(WORDS)
  })

  /** SPEC 10.3. She deletes hers on her other phone meanwhile. */
  it('is never taken as a story', async () => {
    const page = await opens(paati.call)
    page.write(WORDS)
    const story = (await turnsFor(paati.call)).find(({ kind }) => kind === 'story')
    must(await send(paati.call, 'deleteTurn', { turnId: story?.id }))
    await page.send()
    expect(page.now()).toMatchObject({ show: 'writing', words: WORDS, trouble: 'not_open' })
    await world.settle()
    await arjunConfirms()
    expect(JSON.stringify(await turnsFor(meera.call))).not.toContain(WORDS)
  })
})
