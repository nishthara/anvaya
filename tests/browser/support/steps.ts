import { writeFile } from 'node:fs/promises'
import { vi } from 'vitest'
import type { Tab } from './chrome'

/** A phone, as a design is drawn for. */
export const PHONE = { width: 390, height: 844 }
const PATIENCE_MS = 20_000
const RESTS_MS = 200

/** Somebody with a phone, who knows only the steps in docs/FRONTEND.md, and nothing of how a design looks. */
export interface Person {
  open: (url: string) => Promise<void>
  /** Waits until it can be seen. `named` is for one of several: the one that says so. */
  sees: (step: string, named?: string) => Promise<void>
  /** For what is optional in some designs. */
  seesOneOf: (...steps: string[]) => Promise<void>
  isThere: (step: string, named?: string) => Promise<boolean>
  taps: (step: string, named?: string) => Promise<void>
  types: (step: string, text: string) => Promise<void>
  /** What a field holds, a link leads to, or else what it says. */
  reads: (step: string) => Promise<string>
  /** All of its words, also when it has links in it. */
  says: (step: string) => Promise<string>
  photo: (file: string) => Promise<void>
  /** Another phone. */
  holds: (width: number, height: number) => Promise<void>
  /** In the page that is open. 16 is what a phone comes with. */
  needsLetters: (pixels: number) => Promise<void>
  /** How much of it there is to see before anybody scrolls. */
  hasInSight: (step: string) => Promise<'all' | 'some' | 'nothing'>
}

/** The first one that can be seen, scrolled to the middle. Null while there is none, or something lies on top of it. */
const FIND = `(step, named = '') => {
  const all = [...document.querySelectorAll('[data-step="' + step + '"]')]
  const seen = all.filter((one) => one.checkVisibility({ visibilityProperty: true }) && !one.disabled && one.ariaDisabled !== 'true')
  const says = (one) => one !== null && one.textContent.includes(named)
  const element =
    seen.find(says) ?? seen.find((one) => says(one.closest('label'))) ?? seen.find((one) => says(one.closest('[data-step="gathering.side"], [data-step="aloud.reading"]')))
  if (!element) return null
  element.scrollIntoView({ block: 'center', behavior: 'instant' })
  const { left, top, width, height } = element.getBoundingClientRect()
  const [x, y] = [left + width / 2, top + height / 2]
  const above = document.elementFromPoint(x, y)
  return above && (element.contains(above) || above.contains(element)) ? { x, y } : null
}`
const IN_SIGHT = `(step) => {
  window.scrollTo(0, 0)
  const { top, bottom } = document.querySelector('[data-step="' + step + '"]').getBoundingClientRect()
  if (top >= 0 && bottom <= window.innerHeight) return 'all'
  return bottom <= 0 || top >= window.innerHeight ? 'nothing' : 'some'
}`
const READ = `(step) => {
  const named = document.querySelector('[data-step="' + step + '"]')
  const element = named.querySelector('input, textarea, a[href]') ?? named
  return element.value || element.href || element.textContent.trim()
}`

interface Holds {
  /** Taps only what has come to rest, as somebody does who looks first. */
  looksFirst?: boolean
}
export async function holdsPhone(tab: Pick<Tab, 'ask' | 'run'>, { looksFirst = false }: Holds = {}): Promise<Person> {
  const holds = async (width: number, height: number) => {
    await tab.ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true })
  }
  await holds(PHONE.width, PHONE.height)
  const on = (code: string, ...given: string[]) => tab.run(`(${code})(...${JSON.stringify(given)})`)
  const find = async (step: string, named = '') => (await on(FIND, step, named)) as { x: number; y: number } | null
  const waitFor = (steps: string[], named = '') =>
    vi.waitFor(
      async () => {
        let place = null
        for (const step of steps) place ??= await find(step, named)
        if (!place)
          throw new Error(
            `Nothing to see for "${steps.join('" or "')}"${named && ` with "${named}"`} at ${String(await tab.run('location.pathname'))}`,
          )
        return place
      },
      { timeout: PATIENCE_MS, interval: 100 },
    )

  const atRest = async (step: string, named?: string) => {
    const end = Date.now() + PATIENCE_MS
    for (let last = ''; ; await new Promise((resolve) => setTimeout(resolve, RESTS_MS))) {
      const place = await waitFor([step], named)
      if (!looksFirst || JSON.stringify(place) === last) return place
      if (Date.now() > end) throw new Error(`"${step}" never rests`)
      last = JSON.stringify(place)
    }
  }
  const taps = async (step: string, named?: string) => {
    const at = { ...(await atRest(step, named)), button: 'left', clickCount: 1 }
    await tab.ask('Input.dispatchMouseEvent', { type: 'mousePressed', ...at })
    await tab.ask('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at })
  }
  return {
    // A page may take a secret out of its address at once, so where it is says nothing. The steps say when it is there.
    async open(url) {
      await tab.ask('Page.navigate', { url })
    },
    async sees(step, named) {
      await waitFor([step], named)
    },
    async seesOneOf(...steps) {
      await waitFor(steps)
    },
    isThere: async (step, named) => (await find(step, named)) !== null,
    taps,
    async types(step, text) {
      await taps(step)
      await tab.ask('Input.insertText', { text })
    },
    async reads(step) {
      await waitFor([step])
      return String(await on(READ, step))
    },
    async says(step) {
      await waitFor([step])
      return String(await on(`(step) => document.querySelector('[data-step="' + step + '"]').innerText`, step))
    },
    holds,
    async needsLetters(pixels) {
      // Whatever moves now, moves because of this.
      await tab.run(`window.isTouched?.(); document.documentElement.style.fontSize = '${String(pixels)}px'`)
    },
    hasInSight: async (step) => (await on(IN_SIGHT, step)) as 'all' | 'some' | 'nothing',
    async photo(file) {
      const { data } = await tab.ask('Page.captureScreenshot', { format: 'png' })
      await writeFile(file, Buffer.from(String(data), 'base64'))
    },
  }
}
