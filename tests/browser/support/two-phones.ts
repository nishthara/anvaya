import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeAll, expect } from 'vitest'
import type { RequestInput } from '@anvaya/shared'
import { must } from '../../support/people'
import { pictureName } from '../../support/picture-name'
import { startsLocally, watchTerminal } from '../../support/local'
import type { Settings } from '../../support/providers'
import { startsChrome } from './chrome'
import type { Tab } from './chrome'
import { freePort, startDesign } from './design'
import { mayStillMove, movesIn, watchesMoves } from './moves'
import type { Moved } from './moves'
import type { Told } from './play'
import { holdsPhone } from './steps'
import type { Person } from './steps'

/** Which design to play. */
const { DESIGN = 'web-grey', PHOTOS, APP_LANGUAGE } = process.env
/** With APP_LANGUAGE=en-XA every word is 40% longer, to see what doesn't fit. */
const KEEPS_LANGUAGE = `localStorage.setItem('anvaya.language', ${JSON.stringify(APP_LANGUAGE ?? '')})`
/** Its microphone hears a beep, and nobody has to allow it. */
const FAKE_MICROPHONE = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio']

type NewAccount = RequestInput<'signUp'>

interface Phone extends Person {
  tab: Tab
}
export interface Played {
  origin: string
  local: Awaited<ReturnType<ReturnType<typeof startsLocally>>>
  arjun: Phone
  other: Phone
  /** Since somebody was asked whose child it is. Then the admins hear of it. */
  aWeekGoesBy: () => Promise<void>
  /** Everything printed so far, as emails are. */
  printed: () => string
  /** With PHOTOS=folder, a picture of each step goes there. */
  told: Told
}

interface More {
  admin?: NewAccount
  settings?: Settings
}

/**
 * One design with its own API and an empty database, and two people with a phone each. Ask for it inside a test. With
 * `admin`, somebody with that account is there already, and the settings name them. `settings` are more for the API.
 */
export function playsWithTwoPhones(name: string, { admin, settings }: More = {}): () => Played {
  const start = startsLocally()
  const startChrome = startsChrome()
  let played: Played | null = null
  const watched: Tab[] = []

  beforeAll(async () => {
    const printed = watchTerminal()
    const port = await freePort()
    const origin = `http://localhost:${String(port)}`
    const kept = admin ? 'folder' : 'memory'
    const local = await start({ ...settings, DATABASE: kept, FILES: kept, WEB_ORIGIN: origin })
    // The settings name them by an id, which they have only once they signed up.
    const admins = admin ? { ADMINS: must(await local.browser()('signUp', admin)).id } : {}
    if (admin) await local.restart(admins)
    const aWeekGoesBy = () =>
      local.restartsAfter("update child_asked set asked_at = asked_at - interval '7 days'", admins)
    await startDesign(DESIGN, port, local.url())
    const phone = async (): Promise<Phone> => {
      const tab = await startChrome(...FAKE_MICROPHONE)
      if (APP_LANGUAGE) {
        await tab.ask('Page.enable')
        await tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: KEEPS_LANGUAGE })
      }
      if (DESIGN === 'web-grey') {
        await watchesMoves(tab)
        watched.push(tab)
      }
      return { tab, ...(await holdsPhone(tab)) }
    }
    const [arjun, other] = [await phone(), await phone()]
    if (PHOTOS) await mkdir(PHOTOS, { recursive: true })
    let n = 0
    const told: Told = async (who, what) => {
      n += 1
      const file = pictureName(`${name} ${String(n).padStart(2, '0')} ${who} ${what}`)
      if (PHOTOS) await (who === 'Arjun' ? arjun : other).photo(join(PHOTOS, file))
    }
    played = { aWeekGoesBy, printed, origin, local, arjun, other, told }
  }, 90_000)

  const photosOfRed = async () => {
    if (!PHOTOS || !played) return
    for (const [who, phone] of Object.entries({ arjun: played.arjun, other: played.other }))
      await phone.photo(join(PHOTOS, pictureName(`${name} red ${who} ${String(Date.now())}`))).catch(() => undefined)
  }

  // Whatever a test is about, nothing may move under a finger.
  afterEach(async ({ task }) => {
    const isRed = task.result?.state === 'fail'
    const moved: Moved[] = []
    for (const tab of watched) {
      try {
        moved.push(...(await movesIn(tab)).filter((one) => !mayStillMove(one)))
      } catch (reason) {
        // The phone may be what broke, and the test has said so already.
        if (!isRed) throw reason
      }
    }
    if (moved.length > 0 && !isRed) await photosOfRed()
    expect(moved, 'Something to tap moved by itself, perhaps under a finger').toEqual([])
  })

  // What both saw when it went wrong. The phone may be what broke, and then the test has said so already.
  afterEach(async ({ task }) => {
    if (task.result?.state === 'fail') await photosOfRed()
  })

  return () => {
    if (!played) throw new Error('Nothing has started yet')
    return played
  }
}
