import { expect, vi } from 'vitest'
import type { Clock } from './moved-clock'
import { holdsPhone } from './steps'
import type { Person } from './steps'

/** What `openBrowser` in scripts/integrate gives. */
export interface Opened {
  ask: (method: string, params?: object) => Promise<Record<string, unknown>>
}

/**
 * Somebody of the family. They can do what a person can: open Anvaya, tap a link that somebody sent them, and tap their
 * way from there. There is no way to open any other address, so a page that nothing leads to can't be reached.
 */
export interface FamilyPhone extends Omit<Person, 'open' | 'holds' | 'needsLetters' | 'hasInSight'> {
  name: string
  /** Once. After that, they tap. */
  opensAnvaya: () => Promise<void>
  opensLink: (link: string) => Promise<void>
  /** Only for the two who look after Anvaya: nothing in the app leads there, on purpose. */
  opensAdmin: () => Promise<void>
  /** What the settings call them. Nobody reads that on a screen. */
  itsId: () => Promise<string>
  /** Waits until these words are on the page. */
  finds: (words: string) => Promise<void>
  /** After a moment for what may still come. */
  findsNothingOf: (words: string) => Promise<void>
  /** Waits until words that are on the page now are gone, without a tap. */
  losesSightOf: (words: string) => Promise<void>
  /** In a list, or a day. */
  picks: (step: string, value: string) => Promise<void>
  /** A picture on this phone, drawn as SVG. */
  choosesPicture: (step: string, svg: string) => Promise<void>
  /** Taps until they are at home. Fails on a page without a way there. */
  goesHome: () => Promise<void>
  /** Something new at home. What came while home was open waits there until they ask for it. */
  seesAtHome: (step: string, words?: string) => Promise<void>
  goesToCircle: (name: string) => Promise<void>
}

const WAYS_ON = ['go.home', 'go.back', 'post.back', 'say-to.back', 'shelf.back', 'thing.gone', 'delete.done']
/** An open page doesn't move by itself. It says that there is something new, and a tap shows it. */
const SHOWS_NEW = ['home.show-new', 'thing.show-it']
const MOST_TAPS = 6
/** Longer than a page takes to ask for what is new. */
const MAY_STILL_COME_MS = 1500

const PICKS = `(step, value) => {
  const named = document.querySelector('[data-step="' + step + '"]')
  const field = named.matches('input, select') ? named : named.querySelector('input, select')
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, value)
  field.dispatchEvent(new Event(field.matches('select') ? 'change' : 'input', { bubbles: true }))
  return field.value
}`
const CHOOSES = `async (step, svg) => {
  const picture = Object.assign(new Image(), { src: 'data:image/svg+xml,' + encodeURIComponent(svg) })
  await picture.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 900 })
  canvas.getContext('2d').drawImage(picture, 0, 0, 1200, 900)
  const made = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.9))
  const chosen = new DataTransfer()
  chosen.items.add(new File([made], 'picture.jpg', { type: 'image/jpeg' }))
  const field = document.querySelector('[data-step="' + step + '"]')
  field.files = chosen.files
  field.dispatchEvent(new Event('change', { bubbles: true }))
}`

export async function givesAPhone(
  name: string,
  { ask }: Opened,
  { origin, clock }: { origin: string; clock: Clock },
): Promise<FamilyPhone & { setClock: () => Promise<void> }> {
  await ask('Page.enable')
  await ask('Runtime.enable')
  await ask('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Kolkata' })
  const run = async (expression: string): Promise<unknown> => {
    const { result, exceptionDetails } = (await ask('Runtime.evaluate', {
      ...{ expression, awaitPromise: true, returnByValue: true, userGesture: true },
    })) as { result: { value?: unknown }; exceptionDetails?: { exception?: { description?: string } } }
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? 'The page threw something')
    return result.value
  }
  let script: unknown
  const setClock = async () => {
    if (script) await ask('Page.removeScriptToEvaluateOnNewDocument', { identifier: script })
    const source = clock.inPage()
    script = (await ask('Page.addScriptToEvaluateOnNewDocument', { source })).identifier
    await run(source)
  }
  await setClock()

  const { open, ...person } = await holdsPhone({ ask, run }, { looksFirst: true })
  const on = (code: string, ...given: string[]) => run(`(${code})(...${JSON.stringify(given)})`)
  const words = async () => String(await run('document.body.innerText'))
  let hasOpened = false
  const goesHome = async () => {
    for (let taps = 0; taps < MOST_TAPS; taps += 1) {
      await person.seesOneOf('me.open', ...WAYS_ON)
      if (await person.isThere('me.open')) return
      for (const way of WAYS_ON) {
        if (!(await person.isThere(way))) continue
        // A page that is still sending may be another one a moment later. Then they look again.
        await person.taps(way).catch(async (error: unknown) => {
          if (await person.isThere(way)) throw error
        })
        break
      }
    }
    throw new Error(`${name} doesn't get home from ${String(await run('location.pathname'))}`)
  }
  return {
    ...person,
    name,
    setClock,
    async types(step, text) {
      await person.taps(step)
      // At the end of what is there already. An email field has no such place, and is empty.
      await run('document.activeElement.setSelectionRange?.(1e6, 1e6)').catch(() => undefined)
      await ask('Input.insertText', { text })
    },
    async opensAnvaya() {
      if (hasOpened) throw new Error(`${name} has Anvaya open already, and can tap`)
      hasOpened = true
      await open(`${origin}/`)
    },
    async opensLink(link) {
      expect(link).toMatch(/\/(?:join|answer)#/)
      hasOpened = true
      // A link that only differs after "#" doesn't load a page by itself.
      await open('about:blank')
      await open(link)
    },
    opensAdmin: () => open(`${origin}/admin`),
    itsId: async () => String(await run(`fetch('/api/v1/me').then((said) => said.json()).then(({ id }) => id)`)),
    finds: (some) => expect.poll(words, { timeout: 20_000 }).toContain(some),
    async findsNothingOf(some) {
      await new Promise((resolve) => setTimeout(resolve, MAY_STILL_COME_MS))
      for (const step of SHOWS_NEW) if (await person.isThere(step)) await person.taps(step)
      expect(await words()).not.toContain(some)
    },
    losesSightOf: (some) => expect.poll(words, { timeout: 20_000 }).not.toContain(some),
    async picks(step, value) {
      await person.sees(step)
      expect(await on(PICKS, step, value)).toBe(value)
    },
    async choosesPicture(step, svg) {
      await expect.poll(() => run(`document.querySelector('[data-step="${step}"]') !== null`)).toBe(true)
      await on(CHOOSES, step, svg)
    },
    goesHome,
    async seesAtHome(step, some) {
      await goesHome()
      const comes = async () => {
        if (await person.isThere(step, some)) return true
        if (await person.isThere('home.show-new')) await person.taps('home.show-new')
        return false
      }
      await vi.waitUntil(comes, { timeout: 20_000, interval: 100 })
    },
    async goesToCircle(circle) {
      await goesHome()
      await person.taps('circle.open', circle)
      await person.sees('post.open')
      expect(await run('document.querySelector("h1").innerText')).toBe(circle)
    },
  }
}
