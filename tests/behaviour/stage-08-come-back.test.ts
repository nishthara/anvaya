import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { PersonId } from '@anvaya/shared'
import { openPage } from '../../web/src/navigation/open-page'
import { createEverythingNew } from '../../web/src/flows/everything-new'
import { createNewMemory } from '../../web/src/flows/new-memory'
import { createOverheard } from '../../web/src/flows/overheard'
import { theirsAlone } from '../../web/src/flows/theirs'
import { createWhoIsHere } from '../../web/src/flows/who-is-here'
import { PASSWORD, relativeIn } from '../support/circles'
import { APPA_LOGIN, appaJoins, appaTellsAStory, ARJUN, ask, must, QUESTION, storyIn, appaIn } from '../support/people'
import type { Asked } from '../support/people'
import { addPhone, newRecoveryCode, passkeyPerson, signInWith, startRecovery, WRONG } from '../support/passkeys'
import { allThatIsShownTo } from '../support/confirming'
import { addSide } from '../support/gatherings'
import { writeTo, writeToAll } from '../support/letters'
import { asks } from '../support/conversations'
import { createMemory } from '../support/memories'
import { BAD } from '../support/safety'
import { hasNew, isNew, markSeen } from '../support/seen'
import { writes } from '../support/timelines'
import { createWorld } from '../support/world'
import type { World } from '../support/world'
import { atHome, daysPass, markHeard } from '../support/home'

const NEW_PASSWORD = 'lamp-by-the-river'

describe('8. Come back', () => {
  let world: World
  let asked: Asked

  beforeEach(async () => {
    world = await createWorld()
    asked = await appaTellsAStory(world)
  })
  afterEach(() => {
    expect(world.problems).toEqual([])
  })

  it('8.1 Someone still signed in goes straight to Home, with no password.', async () => {
    const page = await openPage(asked.arjun, '/')

    if (page.show !== 'home') throw new Error(`Expected Home, got ${page.show}`)
    expect(page.home.me.name).toBe('Arjun')
    expect(page.home.circles).toEqual([
      { ...asked.circle, pinned: null, hasNew: true, lastArrivedAt: page.home.news[0]?.arrivedAt },
    ])
    expect(page.home.news).toEqual([
      expect.objectContaining({
        kind: 'story',
        from: { personId: appaIn(asked.circle), name: 'Appa' },
        circleName: 'Raman family',
        threadId: asked.thread.id,
      }),
    ])
    expect(await openPage(world.browser(), '/')).toEqual({ show: 'sign_in', then: '/' })
  })

  it('8.2 After signing in, they land on the story or reply their link was for.', async () => {
    await appaJoins(world, asked)
    const link = `/threads/${asked.thread.id}`
    const newPhone = world.browser()

    const first = await openPage(newPhone, link)
    expect(first).toEqual({ show: 'sign_in', then: link })
    must(await newPhone('signIn', APPA_LOGIN))
    if (first.show !== 'sign_in') throw new Error('checked above')

    expect(await openPage(newPhone, first.then)).toMatchObject({ show: 'thread', thread: { id: asked.thread.id } })
  })

  it('8.3 A link opened from the wrong account shows nothing of the story.', async () => {
    const stranger = world.browser()
    must(await stranger('signUp', { ...ARJUN, email: 'stranger@example.com' }))

    const real = await openPage(stranger, `/threads/${asked.thread.id}`)
    const neverExisted = await openPage(stranger, `/threads/${crypto.randomUUID()}`)

    expect(real).toEqual({ show: 'nothing_here' })
    expect(real).toEqual(neverExisted)
  })

  it('8.4 A password reset never reveals who has an account, and signs out other phones.', async () => {
    const visitor = world.browser()
    const known = await visitor('requestPasswordReset', { email: ARJUN.email })
    const unknown = await visitor('requestPasswordReset', { email: 'nobody@example.com' })
    expect(known).toEqual(unknown)
    await world.settle()
    expect(world.signIn.resets.map((reset) => reset.email)).toEqual([ARJUN.email])

    const token = world.signIn.resets[0]?.token ?? ''
    must(await visitor('finishPasswordReset', { token, password: NEW_PASSWORD }))

    expect(await atHome(asked.arjun)).toEqual({ ok: false, error: 'sign_in_required' })
    const oldPassword = { email: ARJUN.email, password: ARJUN.password }
    expect(await visitor('signIn', oldPassword)).toEqual({ ok: false, error: 'wrong_credentials' })
    must(await visitor('signIn', { email: ARJUN.email, password: NEW_PASSWORD }))
    expect(await visitor('finishPasswordReset', { token, password: NEW_PASSWORD })).toEqual({
      ok: false,
      error: 'link_unusable',
    })
  })

  it('8.5 Signing out, or being removed from a circle, ends access at once.', async () => {
    const story = await storyIn(asked)
    const appa = await appaJoins(world, asked)
    must(await appa('play', { turnId: story.id }))

    must(await asked.arjun('removeMember', { circleId: asked.circle.id, personId: appaIn(asked.circle) }))
    expect(await appa('play', { turnId: story.id })).toEqual({ ok: false, error: 'not_found' })
    expect(must(await atHome(appa))).toMatchObject({ circles: [], news: [] })

    const cookie = world.cookieOf(asked.arjun)
    must(await asked.arjun('signOut', {}))
    expect(await atHome(asked.arjun)).toEqual({ ok: false, error: 'sign_in_required' })
    // Even a copy of the old cookie is dead.
    expect((await world.send('GET', '/me', { cookie })).status).toBe(401)
  })
  it('8.6 Someone with a passkey signs in without typing anything.', async () => {
    const { phone, id } = await passkeyPerson(world, 'Kamala')
    const newBrowser = world.browser()
    expect(must(await signInWith(newBrowser, phone)).id).toBe(id)
    expect(await openPage(newBrowser, '/')).toMatchObject({ show: 'home' })
  })

  it('8.7 Choosing a new password by email leaves whoever was in before with nothing: no phone, no passkey and no recovery code.', async () => {
    const proof = { password: ARJUN.password }
    const { phone } = await addPhone(asked.arjun, 'Old phone', proof)
    const { recoveryCode } = must(await newRecoveryCode(asked.arjun, proof))
    must(await asked.arjun('requestPasswordReset', { email: ARJUN.email }))
    await world.settle()
    const token = world.signIn.resets[0]?.token ?? ''
    must(await world.browser()('finishPasswordReset', { token, password: NEW_PASSWORD }))
    expect((await atHome(asked.arjun)).ok).toBe(false)
    expect(await signInWith(world.browser(), phone)).toEqual(WRONG)
    expect(await startRecovery(world.browser(), recoveryCode)).toEqual(WRONG)
  })

  it('8.9 What is new goes by when somebody could first hear it. A story confirmed days after it was told comes first, as on their timeline. What was there before they came into the circle isn’t new.', async () => {
    const { arjun, circle, thread } = asked
    const { id: turnId } = await storyIn(asked)
    const meera = await relativeIn(world, circle, 'Meera')
    await daysPass(world, 3)
    const kamala = await relativeIn(world, circle, 'Kamala')
    const question = { circleId: circle.id, tellerId: kamala.id, question: QUESTION, withoutJoining: false }
    const later = must(await ask(arjun, question)).thread.id
    const told = must(await kamala.call('reply', { threadId: later, said: { kind: 'text', text: 'You hid the key.' } }))
    must(await arjun('confirmSpeaker', { turnId: told.id }))
    must(await arjun('confirmSpeaker', { turnId }))

    const { news } = must(await atHome(meera.call))
    expect(news.map(({ kind, threadId }) => [kind, threadId])).toEqual([
      ['story', thread.id],
      ['question', thread.id],
      ['story', later],
      ['question', later],
    ])
    const newcomer = await relativeIn(world, circle, 'Diya')
    expect([must(await atHome(newcomer.call)).news, await hasNew(newcomer.call, circle)]).toEqual([[], false])
  })

  it('8.10 Only what somebody has seen stops being new. A reply that comes while they listen is still new afterwards. What waits for them alone, such as a question from before they joined, is new until then too.', async () => {
    const { arjun, thread } = asked
    const heard = await storyIn(asked)
    const appa = await appaJoins(world, asked)
    const said = { kind: 'text', text: 'And then she laughed.' } as const
    const reply = must(await appa('reply', { threadId: thread.id, said }))
    must(await markHeard(arjun, thread.id, heard.id))
    expect(must(await atHome(arjun)).news).toMatchObject([{ kind: 'reply', turnId: reply.id }])

    // Arjun asked him long before he joined, and nobody else hears of it.
    expect(must(await atHome(appa)).news).toMatchObject([{ kind: 'question', threadId: thread.id }])
    must(await markHeard(appa, thread.id, thread.turns[0]?.id ?? ''))
    expect(must(await atHome(appa)).news).toEqual([])
  })

  it('8.11 A post, a letter or a memory from somebody else is new until this person has opened it. Nobody else is ever told whether they have.', async () => {
    const { arjun, circle } = asked
    const meera = await relativeIn(world, circle, 'Meera')
    const things = [
      { kind: 'post', id: await writes(arjun, 'The beach', [circle]) },
      { kind: 'letter', id: must(await writeToAll(arjun, circle, 'For all of you')).id },
      { kind: 'memory', id: must(await createMemory(arjun, { title: 'Summer', circleIds: [circle.id] })).id },
    ] as const
    for (const { kind, id } of things) {
      expect([await isNew(meera.call, id), await hasNew(meera.call, circle)], kind).toEqual([true, true])
      const before = await allThatIsShownTo(arjun, circle)
      must(await markSeen(meera.call, kind, id))
      expect(await isNew(meera.call, id), kind).toBe(false)
      expect(await allThatIsShownTo(arjun, circle), 'what the writer is told').toBe(before)
    }
    expect(await hasNew(meera.call, circle)).toBe(false)
  })

  it('8.12 What is their own is never new, nor what came before they were in the circle, unless it is for them alone, nor what they can’t see. A letter is new once it has landed.', async () => {
    const { arjun, circle } = asked
    const early = await writes(arjun, 'Before her', [circle])
    const meera = await relativeIn(world, circle, 'Meera')
    const [own, held] = [await writes(meera.call, 'My own', [circle]), await writes(arjun, `Words ${BAD}`, [circle])]
    expect(await Promise.all([early, own, held].map((id) => isNew(meera.call, id)))).toEqual([false, false, undefined])
    expect(await hasNew(meera.call, circle)).toBe(false)

    const { id } = must(await writeTo(arjun, circle, meera, 'Slowly', { at: new Date(Date.now() + 9e7).toISOString() }))
    expect(await isNew(meera.call, id)).toBeUndefined()
    await world.db.query(`update letter_delivery set lands_at = now()`)
    expect(await isNew(meera.call, id)).toBe(true)
  })

  it('8.15 Everything new is one list, by when it came, with the newest first. A question stays in it until it is heard, however much has come since.', async () => {
    const { arjun, circle } = asked
    const meera = await relativeIn(world, circle, 'Meera')
    const { id: threadId } = await asks({ call: arjun, id: '' as PersonId }, circle, meera)
    const letter = must(await writeTo(arjun, circle, meera, 'Only for you')).id
    const posts: string[] = []
    for (let n = 0; n < 21; n += 1) posts.unshift(await writes(arjun, `Day ${String(n)}`, [circle]))
    const flow = createEverythingNew({ call: meera.call, everyMs: 60_000 })
    await flow.open()
    const seen = () => {
      const state = flow.now()
      return state.show === 'ready' ? state.data : null
    }
    const keys = () => seen()?.things.map((one) => (one.is === 'said' ? one.said.threadId : one.key))
    expect([keys(), seen()?.more]).toEqual([posts.slice(0, 20), 'there'])
    await flow.more()
    expect([keys(), seen()?.more]).toEqual([[...posts, letter, threadId], 'none'])

    must(await markSeen(meera.call, 'letter', letter))
    must(await markHeard(meera.call, threadId, must(await meera.call('seeNews', {})).items[0]?.turnId ?? ''))
    await flow.open()
    expect(keys()).toEqual(posts)
    flow.close()
  })

  it('8.16 What is new says of a story, a side or a reply that it was typed, so that nobody is asked to listen where there is nothing to hear. It never says so of a recording, not even while its file isn’t there.', async () => {
    const { arjun, circle, thread } = asked
    const spoken = await storyIn(asked)
    must(await arjun('confirmSpeaker', { turnId: spoken.id }))
    const meera = await relativeIn(world, circle, 'Meera')
    const side = must(await addSide(meera.call, thread.id, 'It was my tooth.'))
    const appa = await appaJoins(world, asked)
    const reply = must(await appa('reply', { threadId: thread.id, said: { kind: 'text', text: 'And yours!' } }))
    const typed = async () => {
      const { items } = must(await arjun('seeNews', {}))
      return Object.fromEntries(items.map(({ turnId, isWritten }) => [turnId, isWritten]))
    }
    const all = { [spoken.id]: undefined, [side.id]: true, [reply.id]: true }
    expect(await typed()).toEqual(all)
    await world.db.query(`delete from media where path = (select audio_path from turn where id = $1)`, [spoken.id])
    expect(await typed()).toEqual(all)
  })

  it('8.13 What somebody began to say, type or record and hasn’t sent belongs to them alone. If they are signed out on that page, it is still there when they sign in again there. If somebody else signs in, it is gone before anything is shown.', async () => {
    const meera = await relativeIn(world, asked.circle, 'Meera')
    const overheard = createOverheard()
    const here = createWhoIsHere(overheard)
    const call = here.listenIn(overheard.listenIn(world.browser()))
    const signsIn = async (login: { email: string; password: string }) => must(await call('signIn', login))
    const me = await signsIn(ARJUN)

    const page = theirsAlone({ call, here, make: (theirs) => createNewMemory({ call: theirs, put: world.put }) })
    const shown: string[] = []
    page.watch(() => shown.push(JSON.stringify(page.now())))
    page.call('Only for me')
    must(await call('signOut', {}))
    await page.keep()
    expect(page.now()).toMatchObject({ title: 'Only for me', trouble: 'signed_out' })
    expect((await signsIn(ARJUN)).id).toBe(me.id)
    expect(page.now()).toMatchObject({ title: 'Only for me' })

    shown.length = 0
    expect((await signsIn({ email: 'meera@example.com', password: PASSWORD })).id).toBe(meera.id)
    expect(page.now()).toMatchObject({ show: 'writing', title: '', trouble: null })
    expect(shown.join()).not.toContain('Only for me')
    await page.keep()
    expect(must(await meera.call('seeMemories', {})).items).toEqual([])
  })

  it('8.14 Nothing is ever done in the name of somebody who isn’t the one it was begun by. If somebody else has signed in beside a page, what is sent from there does nothing, and the page begins anew. A page opened without a connection belongs to whoever is signed in when it first reaches us.', async () => {
    const meera = await relativeIn(world, asked.circle, 'Meera')
    const beside = world.browser()
    const overheard = createOverheard()
    const here = createWhoIsHere(overheard)
    const call = here.listenIn(overheard.listenIn(beside))
    must(await call('signIn', ARJUN))
    const page = theirsAlone({ call, here, make: (theirs) => createNewMemory({ call: theirs, put: world.put }) })
    page.watch(() => undefined)
    page.call('Only for me')

    must(await beside('signIn', { email: 'meera@example.com', password: PASSWORD }))
    await page.keep()
    expect(must(await meera.call('seeMemories', {})).items).toEqual([])
    expect(page.now()).toMatchObject({ show: 'writing', title: '', trouble: null })
  })
})
