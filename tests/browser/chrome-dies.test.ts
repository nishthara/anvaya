import { expect, it } from 'vitest'
import { startsChrome } from './support/chrome'
import { holdsPhone } from './support/steps'

const start = startsChrome()

/** GitHub's Chrome doesn't always report it. Then it is noticed because the page is silent. */
it('a page that crashes says so, and no test waits for it until its end', async () => {
  const tab = await start()
  const arjun = await holdsPhone(tab)
  const waits = expect(arjun.sees('home.ask')).rejects.toThrow('The page crashed')
  const asks = expect(tab.run('new Promise(() => {})')).rejects.toThrow('The page crashed')
  void tab.ask('Page.navigate', { url: 'chrome://crash' }).catch(() => undefined)
  await asks
  await waits
}, 40_000)

it('a page that is there, but doesn’t answer any more, says so too', async () => {
  const tab = await start()
  void tab.run('for (;;);').catch(() => undefined)
  await expect(tab.run('1')).rejects.toThrow('The page crashed, or doesn’t answer')
}, 40_000)

it('a page may take its time, as long as it answers', async () => {
  const tab = await start()
  expect(await tab.run('new Promise((done) => setTimeout(done, 13_000, "done"))')).toBe('done')
}, 40_000)
