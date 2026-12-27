import { expect, it } from 'vitest'
import { createTitling } from '../../web/src/flows/titling'
import { no, scripted, yes } from '../support/flows'

const thread = { id: 't1' as never, changedAt: 'then' }

function open(answer: unknown) {
  const backend = scripted({ renameThread: answer })
  let looked = 0
  const flow = createTitling(backend.call, () => {
    looked += 1
    return Promise.resolve()
  })
  return { flow, backend, looked: () => looked, asked: () => backend.asked.map(({ input }) => input) }
}

it('gives a title, and takes it away with an empty one', async () => {
  const { flow, asked, looked } = open(yes({}))
  expect(await flow.entitle(thread, '  The well ')).toBe('saved')
  expect(flow.now()).toEqual({ threadId: 't1', is: 'saved' })
  expect(await flow.entitle(thread, '   ')).toBe('saved')
  expect(asked()).toEqual([
    { threadId: 't1', title: 'The well', changedAt: 'then' },
    { threadId: 't1', title: null, changedAt: 'then' },
  ])
  expect(looked()).toBe(2)
})

it('looks again when it has another title since, and never writes over it', async () => {
  const { flow, looked } = open(no('look_again'))
  expect(await flow.entitle(thread, 'The well')).toBe('look_again')
  expect([flow.now()?.is, looked()]).toEqual(['look_again', 1])
})

it('asks nothing for somebody who only listens, or for what is no title', async () => {
  const { flow, asked } = open(yes({}))
  expect(await flow.entitle({ id: thread.id }, 'Mine')).toBeNull()
  expect(flow.now()).toBeNull()
  expect(await flow.entitle(thread, 'a'.repeat(1000))).toBe('title')
  expect(flow.now()?.is).toBe('title')
  expect(asked()).toEqual([])
})

it('says when there is no connection, and asks once for two taps', async () => {
  const { flow, asked } = open(no('offline'))
  const both = await Promise.all([flow.entitle(thread, 'The well'), flow.entitle(thread, 'The well')])
  expect([both, flow.now()?.is, asked().length]).toEqual([['offline', null], 'offline', 1])
})
