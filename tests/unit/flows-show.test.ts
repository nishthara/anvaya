import { describe, expect, it } from 'vitest'
import { createShow } from '../../web/src/flows/show'
import { no, scripted, yes } from '../support/flows'

const scene = (fromWord: number, kept = true) => ({
  ...{ people: ['child'], objects: ['tooth'], place: null, action: 'idle', imagined: false, quote: 'a tooth' },
  ...{ fromWord, toWord: fromWord + 1, kept },
})
const show = (status: string, scenes: object[] = [scene(0), scene(2)]) => yes({ status, scenes })

async function opened(seeShow: object, as: 'asker' | 'teller' | 'other' = 'asker', more: object = {}) {
  const backend = scripted({ seeShow, ...more })
  const flow = createShow({ call: backend.call, turnId: 's1' as never, as })
  await flow.open()
  const seen = () => {
    const now = flow.now()
    if (now.show !== 'ready') throw new Error(`It shows ${now.show}`)
    return now.data
  }
  return { backend, flow, seen }
}
const directed = (backend: ReturnType<typeof scripted>) =>
  backend.asked.filter(({ name }) => name === 'directShow').map(({ input }) => input)

describe('the puppets of a story', () => {
  it.each(['not_offered', 'waiting'])('says nothing about one that is %s', async (status) => {
    const { flow, seen } = await opened(show(status, []))
    expect(seen()).toMatchObject({ is: 'none', playing: [], mayChoose: false, mayEnd: false })
    flow.close()
  })

  it('waits for the yes of whoever asked, and shows nothing beside the story before', async () => {
    const { backend, flow, seen } = await opened(show('preview'))
    expect(seen()).toMatchObject({ is: 'to_look_at', mayChoose: true, mayEnd: false, playing: [] })
    flow.turn(1)
    expect(seen().scenes.map(({ kept }) => kept)).toEqual([true, false])
    backend.answers.directShow = show('approved', [scene(0), scene(2, false)])
    backend.answers.seeShow = backend.answers.directShow
    expect(await flow.approve()).toBe(true)
    expect(directed(backend)).toEqual([{ turnId: 's1', status: 'approved', keepScenes: [0] }])
    expect(seen()).toMatchObject({ is: 'shown', mayChoose: true, trouble: null })
    expect(seen().playing.map(({ fromWord }) => fromWord)).toEqual([0])
    flow.close()
  })

  it('a scene can be put back, and with none left there is nothing to say yes to', async () => {
    const { backend, flow, seen } = await opened(show('preview'))
    flow.turn(0)
    flow.turn(1)
    expect(seen().mayApprove).toBe(false)
    expect(await flow.approve()).toBe(false)
    expect(directed(backend)).toEqual([])
    flow.turn(0)
    expect(seen().mayApprove).toBe(true)
    flow.close()
  })

  it('can be turned off by whoever asked, and on again', async () => {
    const chosen = [scene(0, false), scene(2)]
    const { backend, flow, seen } = await opened(show('approved', chosen), 'asker', { directShow: show('off', chosen) })
    backend.answers.seeShow = show('off', chosen)
    await flow.turnOff()
    // The backend keeps exactly these, so with none everything would be taken out.
    expect(directed(backend)).toEqual([{ turnId: 's1', status: 'off', keepScenes: [1] }])
    expect(seen()).toMatchObject({ is: 'off', mayChoose: true, mayApprove: true, playing: [] })
    await flow.approve()
    expect(directed(backend).at(-1)).toEqual({ turnId: 's1', status: 'approved', keepScenes: [1] })
    flow.close()
  })

  it('whoever told it ends all of them, and names none, because they see only those that are shown', async () => {
    const { backend, flow } = await opened(show('approved'), 'teller', { directShow: show('off', []) })
    await flow.turnOff()
    expect(directed(backend)).toEqual([{ turnId: 's1', status: 'off', keepScenes: [] }])
    flow.close()
  })

  it('once whoever told it has turned them off, there is nothing to choose any more', async () => {
    const { flow, seen } = await opened(show('off', []))
    expect(seen()).toMatchObject({ is: 'none', mayChoose: false })
    flow.close()
  })

  it('whoever told it can end them while they are shown, and the others only watch', async () => {
    const his = await opened(show('approved'), 'teller')
    expect(his.seen()).toMatchObject({ is: 'shown', mayChoose: false, mayEnd: true })
    his.flow.close()
    const hers = await opened(show('approved'), 'other')
    expect(hers.seen()).toMatchObject({ is: 'shown', mayChoose: false, mayEnd: false })
    expect(hers.seen().playing).toHaveLength(2)
    hers.flow.close()
  })

  it('without a connection nothing changes, and it says so', async () => {
    const { flow, seen } = await opened(show('preview'), 'asker', { directShow: no('offline') })
    flow.turn(0)
    expect(await flow.approve()).toBe(false)
    expect(seen()).toMatchObject({ is: 'to_look_at', isBusy: false, trouble: 'offline' })
    expect(seen().scenes.map(({ kept }) => kept)).toEqual([false, true])
    flow.close()
  })
})
