import { setTimeout as pause } from 'node:timers/promises'
import { expect, it } from 'vitest'
import { openProviders } from '../support/providers'

const open = openProviders()

/**
 * Whoever holds a connection and needs a second one can wait for ever, once everybody does. The tests notice that,
 * because all of them have only this one.
 */
it('leaves whoever asks beside their own transaction without an answer, so that no test passes with it', async () => {
  const { database } = await open({ DATABASE: 'memory', FILES: 'memory' })
  for (const ask of [() => database.query('select 1'), () => database.transaction((tx) => tx.query('select 1'))]) {
    let beside: Promise<unknown> = Promise.resolve()
    const first = await database.transaction(() => {
      beside = ask()
      return Promise.race([beside.then(() => 'answered'), pause(300, 'still waiting')])
    })
    expect(first).toBe('still waiting')
    await beside
  }
})
