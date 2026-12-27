import { expect } from 'vitest'
import type { Tab } from './chrome'

/** In the next page: the first answer to "what has changed" waits, and everything that is asked for is counted. */
const HOLDS = `(() => {
  const real = window.fetch
  const held = new Promise((letGo) => { window.letsItGo = letGo })
  window.timesAsked = {}
  window.fetch = async (...asked) => {
    const answer = await real(...asked)
    const { pathname } = new URL(answer.url)
    if (pathname.endsWith('/me/changes')) await held
    window.timesAsked[pathname] = (window.timesAsked[pathname] ?? 0) + 1
    return answer
  }
})()`

/**
 * The live line begins with the page, and its first answer makes every open list ask again. When that comes is chance.
 * This holds it back from the next page that is opened until `letsGo`, which waits until `path` was asked for again.
 */
export async function holdsLiveLine(tab: Tab): Promise<{ letsGo: (path: string) => Promise<void> }> {
  await tab.ask('Page.enable')
  const { identifier } = await tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: HOLDS })
  return {
    async letsGo(path) {
      const times = () => tab.run(`window.timesAsked[${JSON.stringify(path)}] ?? 0`)
      const before = Number(await times())
      await tab.ask('Page.removeScriptToEvaluateOnNewDocument', { identifier })
      await tab.run('window.letsItGo()')
      await expect.poll(async () => Number(await times()), { timeout: 10_000 }).toBeGreaterThan(before)
      // Its answer is there. One frame later it is on the page.
      await tab.run('new Promise((shown) => requestAnimationFrame(() => setTimeout(shown, 50)))')
    },
  }
}
