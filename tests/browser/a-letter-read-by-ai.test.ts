import { afterAll, beforeEach, expect, it, vi } from 'vitest'
import { SECRETS } from '../support/sarvam'
import { block, dictated, parsed } from '../support/sarvam-products'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { movesIn, watchesMoves } from './support/moves'
import { photographs } from './support/paper'
import { playsWithTwoPhones } from './support/two-phones'

const HEARD = 'Dear Paati, the mangoes came on Monday. Your Arjun'
/** Document AI puts what may be crossed out in brackets. */
const ON_PAPER = 'Two cups of rice, [one] cup of dal, and three spoons of geese.'
const MEANT = 'Two cups of rice, one cup of dal, and three spoons of ghee.'

/** Stands in for Sarvam, and for nothing else. No request leaves this machine for it. */
const sarvam = { page: ON_PAPER, asked: [] as string[] }
const ANSWERS: Record<string, () => Response> = {
  'POST /v2/dictate/jobs': () => Response.json({ job_id: 'letter-1', job_state: 'Accepted' }),
  'GET /v2/dictate/jobs/letter-1': () => Response.json(dictated(HEARD)),
  'DELETE /v2/dictate/jobs/letter-1': () => new Response(null, { status: 204 }),
  'POST /doc-ai/v1/job/parse': () => Response.json({ job_id: 'pages-1', status: 'pending' }),
  'GET /doc-ai/v1/job/pages-1/status': () => Response.json({ job_id: 'pages-1', status: 'completed' }),
  'GET /doc-ai/v1/job/pages-1/results': () => Response.json(parsed([sarvam.page === '' ? [] : [block(sarvam.page)]])),
}
const real = globalThis.fetch
vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
  const { origin, pathname } = new URL(input instanceof Request ? input.url : input)
  if (origin !== 'https://api.sarvam.ai') return real(input, init)
  const { method = 'GET', body } = init ?? {}
  if (body instanceof ReadableStream) await new Response(body).arrayBuffer()
  sarvam.asked.push(`${method} ${pathname}`)
  return ANSWERS[`${method} ${pathname}`]?.() ?? Response.json({}, { status: 404 })
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const played = playsWithTwoPhones('letter-by-ai', {
  settings: { ...SECRETS, AI_DICTATION: 'sarvam', AI_PAGES: 'sarvam' },
})
/** AI is looked at every few seconds, and so is the check before anybody else reads it. */
const SOON = { timeout: 20_000 }

type Phone = ReturnType<typeof played>['arjun']
const wordsOn = (phone: Phone) => phone.tab.run('document.body.innerText')
const sees = (phone: Phone, step: string) =>
  phone.tab.run(`[...document.querySelectorAll('[data-step="${step}"]')].some((one) => one.naturalWidth > 0)`)

/** The page that AI types out, in the phone: how wide, whether anything of it is cut off, and how far above the field. */
const PAGE = `(() => {
  const page = document.querySelector('[data-step="post.page"]')
  const field = document.querySelector('[data-step="post.words"]')
  if (!page?.naturalWidth || !field) return null
  const { width, height, bottom } = page.getBoundingClientRect()
  const isWhole = Math.abs(width / height - page.naturalWidth / page.naturalHeight) < 0.01
  return { width, isWhole, isJustAbove: Math.abs(field.getBoundingClientRect().top - bottom) < 70 }
})()`

/** As with a large photo on a slow phone: the page is there for a while before its picture. */
const SLOW_PICTURE = `(() => {
  const { get, set } = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    get,
    set(to) {
      if (this.dataset.step !== 'post.page') return set.call(this, to)
      set.call(this, '/still-reading')
      setTimeout(() => set.call(this, to), 2000)
    },
  })
})()`

/** Where the field stands, and whether the picture above it has come. */
const FIELD = `(() => {
  const field = document.querySelector('[data-step="post.words"]')
  const pages = [...document.querySelectorAll('[data-step="post.page"]')]
  if (!field || pages.length === 0) return null
  return { top: Math.round(field.getBoundingClientRect().top + scrollY), isLoaded: pages.every((one) => one.naturalWidth > 0) }
})()`

/** Marks the wrong words with a finger, and types over them. */
async function corrects(phone: Phone, wrong: string, right: string): Promise<void> {
  await phone.taps('post.words')
  await phone.tab.run(`(() => {
    const field = document.querySelector('[data-step="post.words"]')
    const from = field.value.indexOf(${JSON.stringify(wrong)})
    field.setSelectionRange(from, from + ${String(wrong.length)})
  })()`)
  await phone.tab.ask('Input.insertText', { text: right })
}

/** From the page of the circle, as everybody finds it. */
async function writesToPaati({ arjun }: ReturnType<typeof played>, way: 'say' | 'page'): Promise<void> {
  await arjun.taps('circle.open')
  await arjun.sees('circle.person')
  await arjun.tab.run(
    `[...document.querySelectorAll('[data-step="circle.person"]')].find((one) => one.innerText.includes('Paati')).click()`,
  )
  await arjun.taps('post.open-to-one')
  await arjun.sees('post.only')
  await arjun.taps(`post.way-${way}`)
}

async function sends(phone: Phone): Promise<void> {
  await phone.taps('post.send')
  await phone.seesOneOf('post.done', 'post.agree')
  if (await phone.isThere('post.agree')) await phone.taps('post.agree')
  await phone.sees('post.done')
  await expect.poll(() => wordsOn(phone), SOON).toContain('Paati has it')
}

/** Paati finds it alone, from home, and opens it. */
async function reads({ origin, other: paati }: ReturnType<typeof played>, text: string): Promise<void> {
  await paati.open(`${origin}/`)
  await paati.taps('home.new-letter')
  expect(await paati.says('thing.words')).toBe(text)
}

beforeEach(() => {
  sarvam.asked = []
})

it('AI writes down what Arjun says and types out a page, and Paati reads what Arjun made of it', async () => {
  const all = played()
  const { origin, arjun, other: paati, told } = all
  await arjunAndPaati(all)
  const asked = (step: string) => sarvam.asked.filter((one) => one === step).length

  // Spoken.
  await writesToPaati(all, 'say')
  await arjun.taps('post.record')
  await arjun.sees('post.stop')
  await new Promise((resolve) => setTimeout(resolve, 1500))
  await arjun.taps('post.stop')
  await arjun.sees('post.play-back')
  await arjun.sees('post.read')
  // Only when asked, and only after a yes to AI.
  await arjun.taps('post.read')
  await arjun.sees('post.allow-ai')
  expect(sarvam.asked).toEqual([])
  await told('Arjun', 'is asked before AI hears it')
  await arjun.taps('post.allow-ai')
  await arjun.sees('post.words')
  await expect.poll(() => arjun.reads('post.words'), SOON).toBe(HEARD)
  expect(await wordsOn(arjun)).toContain('AI wrote this down. Please check it, and change what is wrong.')
  await told('Arjun', 'sees what AI wrote down')
  await corrects(arjun, 'Monday', 'Sunday')
  const said = HEARD.replace('Monday', 'Sunday')
  expect(await arjun.reads('post.words')).toBe(said)
  await fitsLargeLetters(arjun)
  await sends(arjun)
  expect(asked('POST /v2/dictate/jobs')).toBe(1)
  await reads(all, said)
  await paati.sees('thing.play')
  await told('Kamala', 'reads the corrected letter, and can hear it')

  // On paper.
  await watchesMoves(arjun.tab)
  await arjun.open(`${origin}/`)
  await writesToPaati(all, 'page')
  await arjun.tab.run(photographs(['Two cups of rice,', 'one cup of dal,', 'three spoons of ghee.']))
  await arjun.sees('post.file')
  await arjun.tab.ask('Fetch.enable', { patterns: [{ urlPattern: '*/still-reading' }] })
  await arjun.tab.run(SLOW_PICTURE)
  await arjun.taps('post.read')
  await expect.poll(() => arjun.tab.run(FIELD)).toMatchObject({ isLoaded: false })
  const early = (await arjun.tab.run(FIELD)) as object
  // It stands there from before the words are there.
  expect(await arjun.reads('post.words')).toBe('')
  await expect.poll(() => arjun.tab.run(FIELD), SOON).toEqual({ ...early, isLoaded: true })
  // The page is whole and as wide as the phone.
  await expect.poll(() => arjun.tab.run(PAGE), SOON).toEqual({ width: 390, isWhole: true, isJustAbove: true })
  const typed = 'Two cups of rice, cup of dal, and three spoons of geese.'
  await expect.poll(() => arjun.reads('post.words'), SOON).toBe(typed)
  expect(await arjun.tab.run(PAGE)).toEqual({ width: 390, isWhole: true, isJustAbove: true })
  expect(await movesIn(arjun.tab)).toEqual([])
  // What may be crossed out is asked about, not decided.
  expect(await wordsOn(arjun)).toMatch(
    /AI typed this out\.[^]*AI is not sure about:\s+one\s+We left it out of the words below\./,
  )
  await arjun.sees('post.page')
  await told('Arjun', 'sees the page, and what AI is not sure about')
  await corrects(arjun, 'rice, cup', 'rice, one cup')
  await corrects(arjun, 'geese', 'ghee')
  expect(await arjun.reads('post.words')).toBe(MEANT)
  await fitsLargeLetters(arjun)
  await sends(arjun)
  await reads(all, MEANT)
  await expect.poll(() => sees(paati, 'thing.file'), SOON).toBe(true)
  await told('Kamala', 'reads the page, and sees it')

  // Nothing could be read. The page stays, and Arjun writes the words.
  sarvam.page = ''
  await arjun.open(`${origin}/`)
  await writesToPaati(all, 'page')
  await arjun.tab.run(photographs(['~~~~~']))
  await arjun.taps('post.read')
  await expect
    .poll(() => wordsOn(arjun), SOON)
    .toContain("It couldn't be read. You can share it as it is, or write the words yourself.")
  await arjun.sees('post.page')
  await told('Arjun', 'learns that it can’t be read')
  await arjun.taps('post.way-write')
  await arjun.types('post.words', 'The ink has run. It says: come soon.')
  await arjun.taps('post.way-page')
  await arjun.sees('post.file')
  await arjun.taps('post.way-write')
  expect(await arjun.reads('post.words')).toBe('The ink has run. It says: come soon.')
  await sends(arjun)
  await reads(all, 'The ink has run. It says: come soon.')
  await expect.poll(() => sees(paati, 'thing.file'), SOON).toBe(true)
  expect(asked('POST /doc-ai/v1/job/parse')).toBe(2)

  // Two pages, and several words that may be crossed out.
  sarvam.page = 'Come [very] soon, and bring [many] mangoes.'
  await arjun.open(`${origin}/`)
  await writesToPaati(all, 'page')
  await arjun.tab.run(photographs(['Come soon,']))
  await arjun.tab.run(photographs(['and bring mangoes.']))
  await expect.poll(() => arjun.tab.run(`document.querySelectorAll('[data-step="post.file"]').length`)).toBe(2)
  await arjun.taps('post.read')
  await expect.poll(() => arjun.reads('post.words'), SOON).toBe('Come soon, and bring mangoes.')
  expect(await wordsOn(arjun)).toMatch(/not sure about:\s+very, many\s+We left them out of the words below\./)
  expect(await arjun.tab.run(`document.querySelectorAll('[data-step="post.page"]').length`)).toBe(2)
  await arjun.sees('post.page')
  await told('Arjun', 'has two pages')
  await fitsLargeLetters(arjun)
}, 240_000)

/** From the next page on, files wait until `window.lineIsBack()`, and `window.drafts` counts what was asked of AI. */
const SLOW_LINE = `(() => {
  const goes = window.fetch
  const line = new Promise((done) => (window.lineIsBack = done))
  window.drafts = 0
  window.fetch = async (input, init) => {
    const method = init?.method ?? input.method
    if (method === 'PUT') {
      window.isGoing = true
      await line
    }
    if (method === 'POST' && new URL(input.url ?? input, location.href).pathname.endsWith('/letter-drafts')) window.drafts += 1
    return goes(input, init)
  }
})()`

it('what Arjun takes out while it still goes up is never given to AI', async () => {
  const all = played()
  const { arjun, origin, told } = all
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: SLOW_LINE })
  const drafts = () => arjun.tab.run('window.drafts')
  const isGoing = () => expect.poll(() => arjun.tab.run('window.isGoing === true')).toBe(true)
  const says = async () => {
    await arjun.taps('post.record')
    await arjun.sees('post.stop')
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await arjun.taps('post.stop')
    await arjun.sees('post.read')
  }

  await arjun.open(`${origin}/`)
  await writesToPaati(all, 'say')
  await says()
  await arjun.taps('post.read')
  await isGoing()
  await arjun.taps('post.take-out')
  await arjun.taps('post.yes-out')
  await arjun.sees('post.record')
  await told('Arjun', 'has taken out the voice while it goes up')
  // The next one is read as ever. By then the first has long gone up, and is the only one that AI never got.
  await says()
  await arjun.tab.run('window.lineIsBack()')
  await arjun.taps('post.read')
  await arjun.taps('post.way-write')
  await expect.poll(() => arjun.reads('post.words'), SOON).toBe(HEARD)
  expect(await drafts()).toBe(1)

  sarvam.page = ON_PAPER
  await arjun.open(`${origin}/`)
  await writesToPaati(all, 'page')
  await arjun.tab.run(photographs(['Not this one.']))
  await arjun.taps('post.read')
  await isGoing()
  await arjun.taps('post.take-out')
  await expect.poll(() => arjun.isThere('post.file')).toBe(false)
  await arjun.tab.run(photographs(['Two cups of rice.']))
  await arjun.tab.run('window.lineIsBack()')
  await arjun.taps('post.read')
  await expect.poll(() => arjun.reads('post.words'), SOON).not.toBe('')
  expect(await drafts()).toBe(1)
  expect(sarvam.asked.filter((one) => one.startsWith('POST'))).toEqual([
    'POST /v2/dictate/jobs',
    'POST /doc-ai/v1/job/parse',
  ])
}, 120_000)
