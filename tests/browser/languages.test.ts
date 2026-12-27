import { describe, expect, it, vi } from 'vitest'
import { startsChrome } from './support/chrome'
import { freePort, startDesign } from './support/design'
import { holdsPhone } from './support/steps'

const startChrome = startsChrome()
// As in a release: nobody asked for the languages that aren't offered.
vi.stubEnv('UNCHECKED_LANGUAGES', '')

const TITLE = 'document.querySelector("h1").innerText'
const GLOBE = `document.querySelector('[data-step="language.open"]').parentElement.parentElement.innerText`

/** The page for signing up, which needs no API. */
async function opens(design: string) {
  const port = await freePort()
  await startDesign(design, port, 'http://127.0.0.1:9')
  const tab = await startChrome()
  const person = await holdsPhone(tab)
  await person.open(`http://localhost:${String(port)}/sign-up`)
  await person.sees('sign-up.name')
  /** What is tapped to get there: the globe, and then the language. */
  const chooses = async (tag: string) => {
    await person.taps('language.open')
    await person.sees('language.choose')
    await tab.run(`document.querySelector('[data-step="language.choose"][lang="${tag}"]').click()`)
  }
  return { person, tab, chooses, title: () => tab.run(TITLE) }
}

describe.each(['web-grey', 'web-lamp'])('%s, in Tamil, which AI translated and nobody has read', (design) => {
  it('can be chosen by everybody, says who translated it, and goes back to English', async () => {
    const { person, tab, title, chooses } = await opens(design)
    const english = await title()
    await chooses('ta-IN')
    await expect.poll(title, { timeout: 10_000 }).toMatch(/\p{Script=Tamil}/u)
    const { sentences } = (await import('../../web-grey/src/copy/languages/ta-IN.json')).default.byAi
    // A phone that starts in Tamil never opens the list, so the mark is beside the globe on every page.
    await expect.poll(() => tab.run(GLOBE)).toContain(sentences['language.mark'].to)
    expect(await tab.run(GLOBE)).not.toContain(sentences['language.byAi'].to)
    // The title takes the focus with its new words, and that closes the list.
    await person.taps('language.open')
    expect(await tab.run(GLOBE)).toContain(sentences['language.byAi'].to)
    await person.taps('language.open')
    await chooses('en-IN')
    await expect.poll(title, { timeout: 10_000 }).toBe(english)
    expect(await tab.run(GLOBE)).not.toMatch(/AI/u)
  }, 90_000)
})
