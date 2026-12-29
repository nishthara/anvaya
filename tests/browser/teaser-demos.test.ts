import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { unstable_startWorker as startWorker } from 'wrangler'
import { inPage, openBrowser } from '../../scripts/integrate/browser.js'
import { VOICES } from '../support/made/voices'
import { temporaryFolders } from '../support/temporary'

/** The films on the page at our address, with the rules for the browser that it is published with. GitHub is played here. */
const FILM = 'https://raw.githubusercontent.com/nishthara/anvaya/demos/stage-1.mp4'
const LONG_FILM = 'https://raw.githubusercontent.com/nishthara/anvaya/demos/film.mp4'
const newFolder = temporaryFolders()
let running: Awaited<ReturnType<typeof startWorker>>
let browser: Awaited<ReturnType<typeof openBrowser>>
const sound = Buffer.from(VOICES['audio/mp4']?.() ?? '')
/** A sound that a browser can really play, which the made-up MP4 isn’t. It looks at what is in a file, not at its name. */
const audible = Buffer.from(VOICES['audio/wav']?.() ?? '')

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

interface Asked {
  requestId: string
  request: { url: string }
}
interface Seen {
  button: boolean
  controls: boolean
  paused: boolean
  from: string
  seconds: number
  says: string
  /** Whether the title and the whole player are on the screen. */
  whole: boolean
}

/** The page as a visitor has it. `films` answers for GitHub, each time the film is asked for. */
async function visits(films: number[], hash = '#demos', [width, height] = [1280, 720]) {
  const phone = await browser.newPhone()
  const asked: string[] = []
  await phone.ask('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
  await phone.ask('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] })
  phone.on('Fetch.requestPaused', ({ requestId, request }: Asked) => {
    asked.push(request.url)
    const responseCode = request.url === FILM ? (films.shift() ?? 500) : 404
    void phone.ask('Fetch.fulfillRequest', {
      requestId,
      responseCode,
      // What GitHub says about any file.
      responseHeaders: [
        { name: 'access-control-allow-origin', value: '*' },
        { name: 'content-type', value: 'application/octet-stream' },
        { name: 'x-content-type-options', value: 'nosniff' },
      ],
      body: responseCode === 200 ? sound.toString('base64') : '',
    })
  })
  const { port } = await running.url
  await phone.ask('Page.navigate', { url: `http://localhost:${port}/${hash}` })
  const see = () =>
    inPage(phone, () => {
      const [button, says, title, player] = ['#demo-play', '#demo-says', '#demo-day-1 h3', '.demo-screen'].map((one) =>
        document.querySelector<HTMLElement>(one),
      )
      const video = document.querySelector('video')
      if (!video || !button || !says || !title || !player) throw new Error('The page isn’t there yet')
      return {
        button: button.offsetParent !== null,
        controls: video.controls && video.offsetParent !== null,
        paused: video.paused,
        from: video.src.split(':')[0],
        seconds: video.duration,
        says: says.textContent,
        whole: title.getBoundingClientRect().top >= 0 && player.getBoundingClientRect().bottom <= innerHeight,
      }
    }) as Promise<Seen>
  await vi.waitFor(async () => {
    expect((await see()).button).toBe(true)
  }, 20_000)
  const press = () =>
    phone.ask('Runtime.evaluate', { expression: `document.querySelector('#demo-play').click()`, userGesture: true })
  return { see, press, films: () => asked.filter((url) => url === FILM).length, leave: () => phone.close() }
}

it('fetches the film on the tap and not before, and then plays it', async () => {
  const visitor = await visits([200])
  expect(visitor.films()).toBe(0)
  await visitor.press()
  await vi.waitFor(async () => {
    const seen = await visitor.see()
    expect(seen).toMatchObject({ button: false, controls: true, from: 'blob' })
    expect(seen.seconds).toBeGreaterThan(0)
  }, 20_000)
  expect(visitor.films()).toBe(1)
  await visitor.leave()
})

it('says so when the film doesn’t come, and lets you try again', async () => {
  const visitor = await visits([503, 200])
  await visitor.press()
  await vi.waitFor(async () => {
    expect(await visitor.see()).toMatchObject({ button: true, says: expect.stringContaining('didn’t come') as string })
  }, 20_000)
  await visitor.press()
  await vi.waitFor(async () => {
    expect(await visitor.see()).toMatchObject({ button: false, controls: true, says: '' })
  }, 20_000)
  await visitor.leave()
})

it.each([
  [1280, 720],
  [390, 844],
])('shows the whole player to whoever has its own address, and never starts it: %i × %i', async (width, height) => {
  const visitor = await visits([200], '#demo-day-1', [width, height])
  await vi.waitFor(async () => {
    expect([visitor.films(), (await visitor.see()).whole]).toEqual([1, true])
  }, 20_000)
  // Letters and pictures above it have come by now, and may not have pushed it away.
  await new Promise((resolve) => setTimeout(resolve, 1500))
  expect(await visitor.see()).toMatchObject({ whole: true, button: true, paused: true, says: '' })
  await visitor.press()
  await vi.waitFor(async () => {
    expect(await visitor.see()).toMatchObject({ button: false, controls: true, from: 'blob' })
  }, 20_000)
  expect(visitor.films()).toBe(1)
  await visitor.leave()
})

type Phone = Awaited<ReturnType<typeof browser.newPhone>>

/** The page from its beginning. GitHub answers with `films`, one after the other, once each may. */
async function arrives(width: number, height: number, films: number[] = [], mayAnswer = Promise.resolve(), hash = '') {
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
        body: responseCode === 200 ? audible.toString('base64') : '',
      }),
    )
  })
  const { port } = await running.url
  await phone.ask('Page.navigate', { url: `http://localhost:${port}/${hash}` })
  await vi.waitFor(async () => {
    expect(await isPressed(phone)).toBe('false')
  }, 20_000)
  return { phone, elsewhere }
}

const isPressed = (phone: Phone) =>
  inPage(phone, () => document.querySelector('#hear:not([hidden])')?.getAttribute('aria-pressed'))
const taps = (phone: Phone, on = '#hear') =>
  phone.ask('Runtime.evaluate', { expression: `document.querySelector('${on}').click()`, userGesture: true })
/** `inSight`: all of the place where the film plays is on the screen. */
const filmIs = (phone: Phone) =>
  inPage(phone, () => {
    const film = document.querySelector<HTMLVideoElement>('#film-player')
    const place = document.querySelector('.film-screen')?.getBoundingClientRect()
    return {
      started: film !== null && (!film.paused || film.ended),
      inSight: place !== undefined && place.top >= 0 && place.bottom <= innerHeight,
    }
  })
const says = (phone: Phone) => inPage(phone, () => document.querySelector('#film-says')?.textContent)

it('lets you hear Dad after a tap, until he is done or you tap again, and asks nobody else for anything', async () => {
  const { phone, elsewhere } = await arrives(390, 844)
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
  const { phone, elsewhere } = await arrives(390, 844, [200], github)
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
  expect([elsewhere, await says(phone)]).toEqual([[LONG_FILM], ''])
  await phone.close()
})

it('starts the film from the button at the top, and only once', async () => {
  const { phone, elsewhere } = await arrives(390, 844, [200])
  await taps(phone, 'header a[href="#film"]')
  await vi.waitFor(async () => {
    expect(await filmIs(phone)).toEqual({ started: true, inSight: true })
  }, 20_000)
  await taps(phone, 'header a[href="#film"]')
  expect(await filmIs(phone)).toEqual({ started: true, inSight: true })
  expect(elsewhere).toEqual([LONG_FILM])
  await phone.close()
})

it('goes to the film for whoever has its address, and doesn’t start it', async () => {
  const { phone, elsewhere } = await arrives(390, 844, [200], undefined, '#film')
  await vi.waitFor(async () => {
    expect(await filmIs(phone)).toEqual({ started: false, inSight: true })
  }, 20_000)
  await new Promise((resolve) => setTimeout(resolve, 1000))
  expect(await filmIs(phone)).toEqual({ started: false, inSight: true })
  expect(elsewhere).toEqual([])
  await phone.close()
})

it('says so when the film doesn’t come, and lets you try again', async () => {
  const { phone } = await arrives(390, 844, [503, 200])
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
  const { phone } = await arrives(width, height)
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
