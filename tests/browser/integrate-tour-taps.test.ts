import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { openBrowser } from '../../scripts/integrate/browser.js'
import type { Asked } from '../../scripts/integrate/gaps.js'
import { guide } from '../../scripts/integrate/tour/guide.js'
import { TRIES, tries } from '../../scripts/integrate/tour/tries.js'
import { temporaryFolders } from '../support/temporary'

/** Home as some designs draw it: the circles once more in a row that can't be seen until somebody scrolls. */
const HOME = `
  <div style="opacity:0;pointer-events:none"><button onclick="wrong('a row nobody sees')">Iyer family</button></div>
  <button onclick="opens('circle')">Iyer family</button>`
const CIRCLE = `
  <button onclick="wrong('Manage circle')">Manage circle</button>
  <button onclick="opens('form')">Add</button>`
const FORM = `
  <label>Their name <input id="name"></label>
  <button onclick="if (document.querySelector('#name').value === 'Ravi') fetch('/v1/circles/7/invitations', { method: 'POST' })">
    Send invitation</button>`
/** Two buttons side by side that make the page wider than a phone, and what is below them as wide as that. */
const WIDE = `
  <div style="display:flex"><button style="flex:none;width:260px">One</button><button style="flex:none;width:260px">Two</button></div>
  <div style="width:520px;display:grid">${FORM}</div>`

const pageOf = (views: Record<string, string>) => `<!doctype html>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Made up</title><body></body><script>
  const views = ${JSON.stringify(views)}
  const opens = (name) => { document.body.innerHTML = views[name] }
  const wrong = (what) => { document.body.innerHTML = 'That was ' + what }
  opens('home')</script>`

const newFolder = temporaryFolders()
const requests: Asked[] = []
let page = ''
const server = createServer(({ method = '', url = '' }, response) => {
  if (method === 'POST') requests.push({ method, path: url, status: 201, flow: '', step: 0 })
  response.writeHead(method === 'POST' ? 201 : 200, { 'content-type': 'text/html' }).end(page)
})
let browser: Awaited<ReturnType<typeof openBrowser>>
let origin = ''

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://localhost:${String((server.address() as AddressInfo).port)}`
  browser = await openBrowser('/dev/null')
}, 60_000)
afterAll(async () => {
  await browser.close()
  server.closeAllConnections()
  server.close()
})

/** Tries to invite Ravi there, and gives back whether it worked and what was tapped. */
async function invites(views: Record<string, string>) {
  page = pageOf(views)
  requests.length = 0
  const tab = await browser.newPhone()
  const how = { folder: await newFolder(), pace: 0, requests, onStep: () => undefined }
  const one = await guide(tab, { id: 'tournew', title: 'Somebody new' }, how)
  await one.opens(`${origin}/`)
  const isDone = await tries(one, TRIES.invite)
  const { steps } = await one.ends()
  await tab.close()
  return { isDone, taps: steps.filter(({ name }) => name === 'tap').map(({ says }) => says) }
}
const [CIRCLES, ADD, SEND] = ['A tap on “Iyer family”', 'A tap on “Add”', 'A tap on “Send invitation”']

it('taps the circle that can be seen, and not the same words in a row that can’t', async () => {
  const { isDone, taps } = await invites({ home: HOME, circle: FORM })
  expect(taps).toEqual([CIRCLES, SEND])
  expect(isDone).toBe(true)
})

it('finds the way to invite somebody when its button only says “Add”', async () => {
  const { isDone, taps } = await invites({ home: CIRCLE, form: FORM })
  expect(taps).toEqual([ADD, SEND])
  expect(isDone).toBe(true)
})

it('taps where a finger would on a page that is wider than the phone', async () => {
  expect(await invites({ home: WIDE })).toEqual({ isDone: true, taps: [SEND] })
})

it('doesn’t tap what lies under something else', async () => {
  const cover = '<div style="position:fixed;inset:0;background:#fff">Welcome</div>'
  expect(await invites({ home: FORM + cover })).toEqual({ isDone: false, taps: [] })
})

it('scrolls to what is further down, and taps it there', async () => {
  const far = `<div style="height:3000px"></div>${FORM}<div style="height:3000px"></div>`
  expect(await invites({ home: far })).toEqual({ isDone: true, taps: [SEND] })
})
