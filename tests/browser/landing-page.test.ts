import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { unstable_startWorker as startWorker } from 'wrangler'
import { inPage, openBrowser } from '../../scripts/integrate/browser.js'
import { VOICES } from '../support/made/voices'
import { temporaryFolders } from '../support/temporary'

/** The page at our address, with the rules for the browser that it is published with. */
const newFolder = temporaryFolders()
let running: Awaited<ReturnType<typeof startWorker>>
let browser: Awaited<ReturnType<typeof openBrowser>>
const FILM = 'https://raw.githubusercontent.com/nishthara/anvaya/demos/film.mp4'
/** A sound that a browser can really play, which the made-up MP4 isn’t. It looks at what is in a file, not at its name. */
const sound = Buffer.from(VOICES['audio/wav']?.() ?? '')

beforeAll(async () => {
  const voice = join(await newFolder(), 'voice.wav')
  await writeFile(voice, VOICES['audio/wav']?.() ?? '')
  browser = await openBrowser(voice)
  running = await startWorker({
    config: fileURLToPath(new URL('../../teaser/wrangler.jsonc', import.meta.url)),
    dev: { server: { port: 0 }, inspector: false, watch: false, logLevel: 'none' },
  })
}, 60_000)
afterAll(async () => {
  await browser.close()
  await running.dispose()
}, 60_000)

type Phone = Awaited<ReturnType<typeof browser.newPhone>>

interface Asked {
  requestId: string
  request: { url: string }
}

/** The page as a visitor has it. GitHub answers with `films`, one after the other, once each may. */
async function visits(width: number, height: number, films: number[] = [], mayAnswer = Promise.resolve()) {
  const phone = await browser.newPhone()
  const elsewhere: string[] = []
  await phone.ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
  await phone.ask('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] })
  phone.on('Fetch.requestPaused', ({ requestId, request }: Asked) => {
    elsewhere.push(request.url)
    const responseCode = films.shift() ?? 404
    void mayAnswer.then(() =>
      phone.ask('Fetch.fulfillRequest', {
        requestId,
        responseCode,
        responseHeaders: [
          { name: 'access-control-allow-origin', value: '*' },
          { name: 'content-type', value: 'application/octet-stream' },
          { name: 'x-content-type-options', value: 'nosniff' },
        ],
        body: responseCode === 200 ? sound.toString('base64') : '',
      }),
    )
  })
  const { port } = await running.url
  await phone.ask('Page.navigate', { url: `http://localhost:${port}/` })
  await vi.waitFor(async () => {
    expect(await isPressed(phone)).toBe('false')
  }, 20_000)
  return { phone, elsewhere }
}

const isPressed = (phone: Phone) =>
  inPage(phone, () => document.querySelector('#hear:not([hidden])')?.getAttribute('aria-pressed'))
const taps = (phone: Phone, on = '#hear') =>
  phone.ask('Runtime.evaluate', { expression: `document.querySelector('${on}').click()`, userGesture: true })
const says = (phone: Phone) => inPage(phone, () => document.querySelector('#film-says')?.textContent)

it('lets you hear Dad after a tap, until he is done or you tap again, and asks nobody else for anything', async () => {
  const { phone, elsewhere } = await visits(390, 844)
  await taps(phone)
  expect(await isPressed(phone)).toBe('true')
  await taps(phone)
  expect(await isPressed(phone)).toBe('false')
  await taps(phone)
  await vi.waitFor(async () => {
    expect(await inPage(phone, () => document.querySelectorAll('.wave .said').length)).toBeGreaterThan(5)
  }, 10_000)
  await vi.waitFor(async () => {
    expect(await isPressed(phone)).toBe('false')
  }, 20_000)
  expect(elsewhere).toEqual([])
  await phone.close()
})

it('fetches the film after the tap, says that it loads, and plays it with sound, controls and subtitles', async () => {
  const waiting: (() => void)[] = []
  const github = new Promise<void>((resolve) => {
    waiting.push(resolve)
  })
  const { phone, elsewhere } = await visits(390, 844, [200], github)
  expect(elsewhere).toEqual([])
  await taps(phone, '#film-play')
  await taps(phone, '#film-play')
  expect(await says(phone)).toBe('The film is loading')
  waiting.forEach((resolve) => {
    resolve()
  })
  const seen = () =>
    inPage(phone, () => {
      const film = document.querySelector<HTMLVideoElement>('#film-player')
      const subtitles = film?.textTracks[0]
      if (!film || !subtitles) return null
      subtitles.mode = 'hidden'
      const plays = !film.paused || film.ended
      return { controls: film.controls, muted: film.muted, plays, subtitles: subtitles.cues?.length }
    })
  await vi.waitFor(async () => {
    expect(await seen()).toEqual({ controls: true, muted: false, plays: true, subtitles: 39 })
  }, 20_000)
  expect([elsewhere, await says(phone)]).toEqual([[FILM], ''])
  await phone.close()
})

it('says so when the film doesn’t come, and lets you try again', async () => {
  const { phone } = await visits(390, 844, [503, 200])
  await taps(phone, '#film-play')
  await vi.waitFor(async () => {
    expect(await says(phone)).toContain('didn’t come')
  }, 20_000)
  await taps(phone, '#film-play')
  await vi.waitFor(async () => {
    expect(await inPage(phone, () => document.querySelector('#film-player') !== null)).toBe(true)
  }, 20_000)
  await phone.close()
})

it.each([
  [360, 640],
  [390, 844],
  [1280, 800],
])('cuts no word off, also with letters twice as large: %i × %i', async (width, height) => {
  const { phone } = await visits(width, height)
  await inPage(phone, () => document.fonts.ready.then(() => true))
  const cutOff = (size: string) =>
    inPage(
      phone,
      (letters: string) => {
        document.documentElement.style.fontSize = letters
        const range = document.createRange()
        return [...document.querySelectorAll('h1, h2, h3, p, li, a, b, button')]
          .filter((part) => part.checkVisibility() && !part.matches('.skip'))
          .filter((part) => {
            range.selectNodeContents(part)
            return [...range.getClientRects()].some(({ left, right }) => left < 0 || right > innerWidth)
          })
          .map((part) => part.textContent)
      },
      size,
    )
  expect(await cutOff('100%')).toEqual([])
  expect(await cutOff('200%')).toEqual([])
  await phone.close()
})
