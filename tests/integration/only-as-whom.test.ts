import { contract } from '@anvaya/shared'
import type { Endpoint, EndpointName, PersonId } from '@anvaya/shared'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createNewMemory } from '../../web/src/flows/new-memory'
import type { NewMemoryFlow } from '../../web/src/flows/new-memory'
import { createChildsPhone } from '../../web/src/flows/childs-phone'
import { createOverheard } from '../../web/src/flows/overheard'
import { theirsAlone } from '../../web/src/flows/theirs'
import { createWhoIsHere } from '../../web/src/flows/who-is-here'
import { newPerson, PASSWORD, relativeIn } from '../support/circles'
import type { Someone } from '../support/circles'
import { ARJUN, arjunStartsACircle, must } from '../support/people'
import { expectProblem } from '../support/problems'
import { askedOf, isForAdmins } from '../support/requests'
import { createWorld } from '../support/world'
import type { World } from '../support/world'

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 })

const HEADER = 'x-anvaya-person'
const NOBODYS = '00000000-0000-4000-8000-000000000000'
const REST = { text: 'They were sour.', happened: null, things: [], circleIds: [] }
const names = Object.keys(contract) as EndpointName[]
const sending = names.filter((name) => (contract[name] as Endpoint).method !== 'GET')

describe('the backend, told who the page believes is here', () => {
  let world: World
  let arjun: Call
  let me: PersonId
  let meera: Someone
  beforeAll(async () => {
    world = await createWorld()
    let circle
    ;({ arjun, circle } = await arjunStartsACircle(world))
    me = must(await arjun('seeProfile', {})).id
    meera = await relativeIn(world, circle, 'Meera')
  })
  const sends = (name: string, as: string | null, body = '{}', cookie = world.cookieOf(arjun)) => {
    const { method, path } = askedOf(name)
    const headers = { cookie, 'content-type': 'application/json', ...(as !== null && { [HEADER]: as }) }
    return world.send(method, path.replaceAll(/:\w+/g, NOBODYS), headers, method === 'GET' ? '' : body)
  }

  it('does nothing of what is sent for somebody else, whatever it is, before it reads any of it', async () => {
    for (const name of sending.filter((name) => !isForAdmins(name))) {
      const answer = await sends(name, meera.id, 'not even JSON')
      expect(answer.status, name).toBe(409)
      expect(answer.headers.getSetCookie(), name).toEqual([])
      await expectProblem(answer, 409, 'somebody_else_here')
    }
    expect((await arjun('seeProfile', {})).ok).toBe(true)
  })

  it('has no more to say than that, whoever was named', async () => {
    const said = await Promise.all(
      [meera.id, NOBODYS, 'nobody at all', ''].map(async (as) => (await sends('createMemory', as)).text()),
    )
    expect(new Set(said).size).toBe(1)
    expect(said[0]).not.toContain(me)
  })

  it('keeps nothing, not even the id it was sent under', async () => {
    const sendId = '11111111-1111-4111-8111-111111111111'
    const memory = JSON.stringify({ title: 'Mangoes', ...REST, sendId })
    expect((await sends('createMemory', meera.id, memory)).status).toBe(409)
    expect(must(await arjun('seeMemories', {})).items).toEqual([])
    expect((await sends('createMemory', me, memory)).status).toBe(201)
  })

  it('answers as ever to who it is, to whoever says nothing, and to all who only look', async () => {
    expect((await sends('createMemory', me)).status).toBe(400)
    expect((await sends('createMemory', null)).status).toBe(400)
    expect((await sends('seeProfile', meera.id)).status).toBe(200)
  })

  it('gives nobody anything for a name', async () => {
    await expectProblem(await sends('createMemory', me, '{}', ''), 401, 'sign_in_required')
    const stranger = await newPerson(world, 'Ravi')
    const answer = await sends('changeCircle', stranger.id, '{"name":"Ours"}', world.cookieOf(stranger.call))
    await expectProblem(answer, 404, 'not_found')
  })

  it('still says of the addresses of admins only that there is nothing', async () => {
    for (const name of sending.filter(isForAdmins)) expect((await sends(name, meera.id)).status, name).toBe(404)
  })
})

/** One page of a phone on which Arjun has signed in. Another page of it is `beside`. */
function aPage(world: World) {
  const beside = world.browser()
  const sent: { name: EndpointName; as: string | undefined }[] = []
  let isOffline = false
  const plain = (async (name, input, as) => {
    if (isOffline) return { ok: false, error: 'offline' }
    sent.push({ name, as })
    return beside(name, input, as)
  }) as Call
  const overheard = createOverheard()
  const here = createWhoIsHere(overheard)
  const kept = new Map<string, string>()
  const childsPhone = createChildsPhone({
    getItem: (name) => kept.get(name) ?? null,
    setItem: (name, value) => kept.set(name, value),
    removeItem: (name) => kept.delete(name),
  })
  // As in `backend.ts`.
  const call = here.listenIn(childsPhone.listenIn(overheard.listenIn(plain)))
  let theirs = call
  const flow: NewMemoryFlow = theirsAlone({
    call,
    here,
    make(given) {
      theirs = given
      return createNewMemory({ call: given, put: world.put })
    },
  })
  return {
    ...{ call, here, flow, beside, sent },
    theirs: (() => theirs) as () => Call,
    goes: (is: 'offline' | 'online') => {
      isOffline = is === 'offline'
    },
  }
}

describe('a page that somebody has begun something on', () => {
  let world: World
  let page: ReturnType<typeof aPage>
  let meera: Someone
  const sentBy = async (call: Call) => must(await call('seeMemories', {})).items.map(({ title }) => title)

  beforeEach(async () => {
    world = await createWorld()
    const { circle } = await arjunStartsACircle(world)
    meera = await relativeIn(world, circle, 'Meera')
    page = aPage(world)
    must(await page.beside('signIn', ARJUN))
  })
  const writes = async () => {
    page.flow.watch(() => undefined)
    await page.here.settled()
    page.flow.call('Only for me')
    page.flow.write('Nobody has read this.')
  }
  const meeraSignsInBeside = async () => {
    must(await page.beside('signIn', { email: 'meera@example.com', password: PASSWORD }))
  }

  it('sends nothing as somebody else when both pages are in front beside each other', async () => {
    await writes()
    await meeraSignsInBeside()
    await page.flow.keep()
    expect(await sentBy(meera.call)).toEqual([])
    expect(page.flow.now()).toMatchObject({ show: 'writing', title: '', trouble: null })
    // Nor by itself afterwards.
    expect(page.sent.filter(({ name }) => name === 'createMemory')).toHaveLength(1)
  })

  it('nor when the phone had no connection as the page came to the front', async () => {
    await writes()
    await meeraSignsInBeside()
    page.goes('offline')
    page.here.look()
    await page.here.settled()
    page.goes('online')
    await page.flow.keep()
    expect(await sentBy(meera.call)).toEqual([])
    expect(page.flow.now()).toMatchObject({ title: '' })
  })

  it('keeps what they wrote when we can’t hear who is here instead, and shows no more than that they are out', async () => {
    await writes()
    await meeraSignsInBeside()
    const { theirs, goes } = page
    const refused = theirs()('createMemory', { title: 'Only for me', ...REST })
    await vi.waitFor(() => {
      expect(page.sent.at(-1)?.name).toBe('createMemory')
    })
    goes('offline')
    expect(await refused).toEqual({ ok: false, error: 'sign_in_required' })
    expect(page.flow.now()).toMatchObject({ title: 'Only for me' })
  })

  it('asks first who is here when it never heard it, and sends nothing until it has', async () => {
    page.goes('offline')
    await writes()
    await page.flow.keep()
    expect(page.sent).toEqual([])
    expect(page.flow.now()).toMatchObject({ title: 'Only for me' })
    page.goes('online')
    await page.flow.keep()
    expect(page.sent.map(({ name }) => name).slice(0, 2)).toEqual(['seeProfile', 'createMemory'])
    expect(page.sent[1]?.as).toBe(must(await page.beside('seeProfile', {})).id)
  })

  it('says whose it is with everything it sends, except for signing out, coming in, a link and a child’s phone', async () => {
    await writes()
    const me = must(await page.beside('seeProfile', {})).id
    const without: string[] = []
    const heard = createOverheard()
    const here = createWhoIsHere(heard)
    const call = here.listenIn(
      heard.listenIn((async (name, _input, as) => {
        if (name === 'seeProfile') return page.beside('seeProfile', {})
        if (as !== me) without.push(name)
        return { ok: false, error: 'internal' }
      }) as Call),
    )
    let theirs = call
    const make = (given: Call) => {
      theirs = given
      return { now: () => 0, watch: () => () => undefined }
    }
    theirsAlone({ call, here, make })
    for (const name of sending) await theirs(name, {})
    const free = ['anyone', 'link_holder', 'invitation_holder', 'child_view']
    const expected = sending.filter((name) => name === 'signOut' || free.includes(contract[name].access.who))
    expect(without.toSorted()).toEqual(expected.toSorted())
  })
})
