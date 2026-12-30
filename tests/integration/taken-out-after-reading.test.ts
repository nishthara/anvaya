import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import { createPosting } from '../../web/src/flows/posting'
import type { Readable } from '../../web/src/flows/posting-state'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { allowAi, catchUp, draftWorld, SPOKEN, WRITTEN } from '../support/letter-drafts'
import type { DraftWorld } from '../support/letter-drafts'
import { twoWriters } from '../support/letters'
import type { Writers } from '../support/letters'
import { jpeg } from '../support/made/jpeg'
import { VOICES } from '../support/made/voices'
import { must } from '../support/people'
import { seePost } from '../support/timelines'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 30_000 })
const LONG_ENOUGH_MS = 1100

let world: DraftWorld
let family: Writers
let flow: ReturnType<typeof createPosting>
beforeEach(async () => {
  world = await draftWorld()
  family = await twoWriters(world)
  await allowAi(family.arjun.call)
  meanwhile = null
  const wav = new Blob([VOICES['audio/wav']?.() ?? new Uint8Array()], { type: 'audio/wav' })
  const { listen } = fakeMicrophone({ audio: wav, contentType: 'audio/wav' })
  const { call } = family.arjun
  flow = createPosting({ call, put, listen, sound: fakeSound, start: { circleId: family.circle.id } })
  await flow.open()
})
afterEach(() => {
  flow.close()
  expect(world.problems).toEqual([])
})

/** Happens in the middle of the next upload. */
let meanwhile: (() => void) | null = null
const put = async (url: string, file: Blob) => {
  meanwhile?.()
  meanwhile = null
  world.upload(url, new Uint8Array(await file.arrayBuffer()))
  return true
}
const now = () => {
  const state = flow.now()
  if (state.show !== 'writing') throw new Error(`It shows ${state.show}`)
  return state
}
const page = (orientation: number) => new File([jpeg({ orientation })], 'page.jpg', { type: 'image/jpeg' })
const takesOutPage = (nth: number) => {
  flow.remove(now().files[nth]?.key ?? '')
}
async function speaks(): Promise<void> {
  await flow.record()
  await new Promise((resolve) => setTimeout(resolve, LONG_ENOUGH_MS))
  await flow.stop()
}
/** AI is done once the regular work was, and the page has looked again. */
async function reads(what: Readable): Promise<void> {
  await flow.read(what)
  expect(now().reading).toEqual({ is: 'waiting' })
  await catchUp(world, 5)
  await vi.waitFor(() => {
    expect(now().reading.is).toBe('ready')
  }, 10_000)
}
/** What the family then sees. At the first press. */
async function goes(call: Call = family.meera.call) {
  await flow.send()
  const state = flow.now()
  if (state.show !== 'shared') throw new Error(`It stays, at ${JSON.stringify(now().trouble)}`)
  await world.settle()
  return must(await seePost(call, state.things[0]?.id ?? ''))
}

describe('something goes at the first press', () => {
  it('two pages that AI typed out, and one of them taken out', async () => {
    flow.add([page(1), page(2)], 'page')
    await reads('page')
    takesOutPage(0)
    const seen = await goes()
    expect(seen.text).toBe(WRITTEN)
    expect(seen.media.map(({ kind }) => kind)).toEqual(['page'])
  })

  it('a voice that AI wrote down, beside a page that it typed out, and the voice taken out', async () => {
    await speaks()
    await reads('voice')
    flow.add([page(1)], 'page')
    await reads('page')
    flow.recordAgain()
    const seen = await goes()
    expect(seen.text).toBe(`${SPOKEN}\n\n${WRITTEN}`)
    expect(seen.media.map(({ kind }) => kind)).toEqual(['page'])
  })

  it('a voice and a page, after AI had read both', async () => {
    await speaks()
    await reads('voice')
    flow.add([page(1)], 'page')
    await reads('page')
    const seen = await goes()
    expect(seen.media.map(({ kind }) => kind).toSorted()).toEqual(['page', 'voice'])
  })

  it('a voice that AI wrote down, and a page added to it', async () => {
    await speaks()
    await reads('voice')
    flow.add([page(1)], 'page')
    const seen = await goes()
    expect(seen.media.map(({ kind }) => kind)).toEqual(['voice', 'page'])
  })
})

describe('what he takes out while it goes up is never given to AI', () => {
  const drafts = async () => (await world.db.query('select 1 from letter_draft')).rows.length
  async function reading(what: Readable, does: () => void): Promise<void> {
    meanwhile = () => {
      expect(now().reading).toEqual({ is: 'sending' })
      does()
    }
    await flow.read(what)
    expect(meanwhile).toBeNull()
    await catchUp(world, 5)
  }

  it('his voice', async () => {
    await speaks()
    await reading('voice', flow.recordAgain)
    expect([await drafts(), now().reading, now().words]).toEqual([0, { is: 'none' }, ''])
    // Another one is read as ever.
    await speaks()
    await reads('voice')
    expect([await drafts(), now().words]).toEqual([1, SPOKEN])
  })

  it('a page', async () => {
    flow.add([page(1)], 'page')
    await reading('page', () => {
      takesOutPage(0)
    })
    expect([await drafts(), now().reading, now().words]).toEqual([0, { is: 'none' }, ''])
  })

  it('one page of two, and the other only when he asks again', async () => {
    flow.add([page(1), page(2)], 'page')
    await reading('page', () => {
      takesOutPage(0)
    })
    expect(await drafts()).toBe(0)
    await reads('page')
    expect((await goes()).media.map(({ kind }) => kind)).toEqual(['page'])
  })

  it('and nothing at all, once he has left the page', async () => {
    await speaks()
    await reading('voice', flow.close)
    expect(await drafts()).toBe(0)
  })
})

describe('words that AI wrote stay marked', () => {
  const files = ({ media }: Awaited<ReturnType<typeof goes>>) => media.map(({ kind }) => kind)

  it('when the voice is taken out, and he corrected them', async () => {
    await speaks()
    await reads('voice')
    flow.write('Dear Meera, the MANGOES came!')
    flow.recordAgain()
    const seen = await goes()
    expect(seen).toMatchObject({ text: 'Dear Meera, the MANGOES came!', textFrom: 'speech', media: [] })
  })

  it('when a new recording goes, and never the old one', async () => {
    await speaks()
    await reads('voice')
    flow.recordAgain()
    await speaks()
    const seen = await goes()
    expect([seen.textFrom, files(seen)]).toEqual(['speech', ['voice']])
  })

  it('when the page is taken out, which then stays with him', async () => {
    flow.add([page(1)], 'page')
    await reads('page')
    takesOutPage(0)
    const seen = await goes()
    expect(seen).toMatchObject({ text: WRITTEN, textFrom: 'pages', media: [] })
  })

  it('in a letter to one person too', async () => {
    await speaks()
    await reads('voice')
    flow.recordAgain()
    flow.sendTo('one')
    flow.chooseReader(family.meera.id)
    await flow.send()
    const { items } = must(await family.meera.call('seeLetters', {}))
    expect(items).toMatchObject([{ text: SPOKEN, textFrom: 'speech', media: [] }])
  })

  it('and not once he emptied the field and typed his own', async () => {
    await speaks()
    await reads('voice')
    flow.recordAgain()
    flow.write('')
    flow.write('My own words')
    expect(await goes()).not.toHaveProperty('textFrom')
  })
})
