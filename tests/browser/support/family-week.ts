import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Language } from '@anvaya/shared'
import { afterAll, beforeAll, vi } from 'vitest'
import { openBrowser } from '../../../scripts/integrate/browser.js'
import { startsLocally, watchTerminal } from '../../support/local'
import { VOICES } from '../../support/made/voices'
import { temporaryFolders } from '../../support/temporary'
import { freePort, startDesign } from './design'
import { givesAPhone } from './family-phone'
import type { FamilyPhone } from './family-phone'
import { movesTheClock } from './moved-clock'

const { DESIGN = 'web-grey', PHOTOS } = process.env
/** A Monday evening. */
const BEGINS = '2027-01-04T18:30:00+05:30'
const NAMES = ['Arjun', 'Meera', 'Paati', 'Suresh', 'Nila', 'Lakshmi'] as const
type Name = (typeof NAMES)[number]
type HeldPhone = Awaited<ReturnType<typeof givesAPhone>>

export interface Week {
  phone: (name: Name) => FamilyPhone
  /** One short line for whoever watches. A test that fails repeats it. */
  tells: (line: string) => void
  /** For the server, its database and every phone. Nobody waits. */
  timeGoesBy: (to: { minutes: number } | { until: string }) => Promise<void>
  /** What the rehearsed AI makes of these words in another language. In a film they read like a real translation. */
  translated: (words: string, to: Language) => string
  /** The private link in an email that Anvaya sent them. */
  linkFor: (email: string) => Promise<string>
  /** Stops the backend and starts it with these settings, as a release would. */
  restarts: (settings: Record<string, string>) => Promise<void>
}

export interface Chapter {
  title: string
  /** Whose phones are side by side in the film. */
  phones: Name[]
  plays: (week: Week) => Promise<void>
}

/** One family, one backend and one browser for the whole week. Ask for it inside a test. */
export function livesAWeek(): () => Week & { line: () => string; photo: (chapter: string) => Promise<void> } {
  const newFolder = temporaryFolders()
  const start = startsLocally()
  const phones = new Map<Name, HeldPhone>()
  let week: ReturnType<ReturnType<typeof livesAWeek>> | null = null
  let end = () => Promise.resolve()
  afterAll(() => end())

  beforeAll(async () => {
    const printed = watchTerminal()
    const clock = movesTheClock(BEGINS)
    const port = await freePort()
    const origin = `http://localhost:${String(port)}`
    const local = await start({ WEB_ORIGIN: origin })
    // Paati reads Tamil. This offers it also as long as no person has checked its words.
    vi.stubEnv('UNCHECKED_LANGUAGES', 'yes')
    await startDesign(DESIGN, port, local.url())
    vi.unstubAllEnvs()
    const voice = join(await newFolder(), 'voice.wav')
    await writeFile(voice, VOICES['audio/wav']?.() ?? '')
    const browser = await openBrowser(voice)
    end = () => browser.close()
    for (const name of NAMES) phones.set(name, await givesAPhone(name, await browser.newPhone(), { origin, clock }))

    let settings: Record<string, string> = {}
    let line = ''
    week = {
      phone(name) {
        const phone = phones.get(name)
        if (!phone) throw new Error(`${name} has no phone`)
        return phone
      },
      tells: (now) => void (line = now),
      line: () => line,
      async timeGoesBy(to) {
        clock.moveTo('until' in to ? to.until : new Date(Date.now() + to.minutes * 60_000))
        for (const phone of phones.values()) await phone.setClock()
        // What the server does every minute, it does when it starts too.
        await local.restartsAfter('select 1', settings)
      },
      translated: (words, to) => `[${to}] ${words}`,
      linkFor: (email) =>
        vi.waitFor(() => {
          const link = printed()
            .split(`--- Email to ${email}:`)[1]
            ?.match(/\/(?:join|answer)#[\w-]+/)?.[0]
          if (!link) throw new Error(`No link was sent to ${email}`)
          return origin + link
        }, 10_000),
      async restarts(more) {
        settings = { ...settings, ...more }
        await local.restartsAfter('select 1', settings)
      },
      /** With PHOTOS=folder, how each phone looks at the end of a chapter. */
      async photo(chapter) {
        if (!PHOTOS) return
        await mkdir(PHOTOS, { recursive: true })
        for (const [name, phone] of phones)
          await phone.photo(join(PHOTOS, `${chapter} ${name}.png`.replaceAll(' ', '-')))
      },
    }
  }, 120_000)

  return () => {
    if (!week) throw new Error('Nothing has started yet')
    return week
  }
}
