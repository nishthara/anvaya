import { describe, expect, it } from 'vitest'
import { createPrivateLink, hasPrivateLink } from '../../web/src/flows/stop-link'
import { no, scripted, yes } from '../support/flows'

const appa = { personId: 'raman', name: 'Raman' }
const part = { mayHandOver: true, thread: { teller: appa } }
const members = [{ id: 'raman', joined: false }]

describe('stopping a private link', () => {
  it('is only for whoever asked somebody who has no account', () => {
    const may = (one: object, all: object[]) => hasPrivateLink({ ...part, ...one } as never, all as never)
    expect(may({}, members)).toBe(true)
    expect(may({ mayHandOver: false }, members)).toBe(false)
    expect(may({}, [{ id: 'raman', joined: true }])).toBe(false)
    expect(may({}, [])).toBe(false)
  })

  it('stops it once, and then says so', async () => {
    const backend = scripted({ cancelLink: yes({ done: true }) })
    const flow = createPrivateLink(backend.call, 't1' as never)
    expect(flow.now()).toEqual({ is: 'nothing' })
    await Promise.all([flow.stop(), flow.stop()])
    await flow.stop()
    expect(backend.asked).toEqual([{ name: 'cancelLink', input: { threadId: 't1' } }])
    expect(flow.now()).toEqual({ is: 'stopped' })
  })

  it('without a connection the link still works, and it can be tried again', async () => {
    const backend = scripted({ cancelLink: no('offline') })
    const flow = createPrivateLink(backend.call, 't1' as never)
    await flow.stop()
    expect(flow.now()).toEqual({ is: 'refused', why: 'offline' })
    backend.answers.cancelLink = yes({ done: true })
    await flow.stop()
    expect(flow.now()).toEqual({ is: 'stopped' })
  })
})
