import { expect, it } from 'vitest'
import { must } from '../support/people'
import { DOUBTFUL } from '../support/safety'
import { createPost } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('face')

/** How many pictures of faces can really be seen, and not only stand in the page. */
const FACES = `[...document.querySelectorAll('[data-step="face.picture"]')].filter((one) => one.naturalWidth > 0).length`

/** A photo as a phone keeps it: upside down, with a note that says so, and with where it was taken. */
const chooses = `(async () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 })
  const paint = canvas.getContext('2d')
  paint.fillStyle = 'blue'
  paint.fillRect(0, 0, 1600, 600)
  paint.fillStyle = 'red'
  paint.fillRect(0, 600, 1600, 600)
  const photo = await new Promise((done) => canvas.toBlob(done, 'image/jpeg'))
  const turned = [0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0]
  const note = [...'Exif'].map((one) => one.charCodeAt(0)).concat(0, 0, turned, [...'made-up garden'].map((one) => one.charCodeAt(0)))
  const head = [0xff, 0xe1, 0, note.length + 2, ...note]
  const chosen = new DataTransfer()
  chosen.items.add(new File([photo.slice(0, 2), new Uint8Array(head), photo.slice(2)], 'me.jpg', { type: 'image/jpeg' }))
  const field = document.querySelector('[data-step="picture.choose"]')
  field.files = chosen.files
  field.dispatchEvent(new Event('change', { bubbles: true }))
})()`
/** Before the page is there, because it takes `fetch` only once. */
const REMEMBERS_SENT = `{
  const real = window.fetch
  window.fetch = (...asked) => {
    if (asked[1]?.body instanceof Blob) window.wasSent = asked[1].body
    return real(...asked)
  }
}`
/** What left the phone: its size, whether the note is still in it, and its colours at the top and at the bottom. */
const SENT = `(async () => {
  const text = await window.wasSent.text()
  const image = await createImageBitmap(window.wasSent)
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
  const paint = canvas.getContext('2d')
  paint.drawImage(image, 0, 0)
  const at = (y) => (paint.getImageData(image.width / 2, y, 1, 1).data[0] > 128 ? 'red' : 'blue')
  const size = [image.width, image.height]
  const note = text.includes('Exif') || text.includes('garden')
  return JSON.stringify({ type: window.wasSent.type, size, note, top: at(20), bottom: at(image.height - 20) })
})()`

it('Arjun chooses a picture, Paati sees it wherever Arjun stands, and it goes everywhere when Arjun takes it away', async () => {
  const all = played()
  const { arjun, other: paati, told } = all
  const { call, circle, paati: paatis } = await arjunAndPaati(all)
  const faces = (phone: typeof arjun) => expect.poll(() => phone.tab.run(FACES), { timeout: 20_000 })
  must(await createPost(call, { text: 'The first mango', circleIds: [circle.id] }))

  expect(await arjun.isThere('face.picture')).toBe(false)
  await arjun.tab.ask('Page.enable')
  await arjun.tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: REMEMBERS_SENT })
  await arjun.open(`${all.origin}/`)
  await arjun.taps('me.open')
  await arjun.sees('picture')
  expect(await arjun.isThere('picture.take-away')).toBe(false)
  await told('Arjun', 'has no picture, and only a letter')
  await arjun.tab.run(chooses)
  await arjun.sees('picture.kept')
  expect(JSON.parse(String(await arjun.tab.run(SENT)))).toEqual({
    ...{ type: 'image/jpeg', size: [512, 512], note: false, top: 'red', bottom: 'blue' },
  })
  await faces(arjun).toBe(1)
  await fitsLargeLetters(arjun)
  await told('Arjun', 'has chosen one')

  // In the ball of their circle on home, which was open all the time.
  await faces(paati).toBe(1)
  await told('Kamala', 'sees Arjun on home')
  await paati.taps('circle.open')
  // Among the people, and on the card of the post.
  await faces(paati).toBe(2)
  await told('Kamala', 'sees Arjun beside everything of theirs')
  await fitsLargeLetters(paati)
  const { items } = must(await paatis('seeCircles', {}))
  expect(items[0]?.members.filter(({ pictureId }) => pictureId !== null)).toHaveLength(1)

  // Nothing that this phone can't read is sent, and the one from before stays.
  await arjun.tab.run(`(() => {
    window.wasSent = null
    const chosen = new DataTransfer()
    chosen.items.add(new File(['no photo'], 'me.heic', { type: 'image/heic' }))
    const field = document.querySelector('[data-step="picture.choose"]')
    field.files = chosen.files
    field.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  const said = () => arjun.tab.run('document.querySelector("main").innerText')
  await expect.poll(said).toContain('nothing was sent')
  expect(await arjun.tab.run('window.wasSent === null')).toBe(true)
  await told('Arjun', 'chose something that this phone cannot read')

  // Saving the name leaves it as it is.
  await arjun.taps('me.save')
  await arjun.sees('picture.take-away')
  await faces(arjun).toBe(1)
  // A name that nobody else may see yet, so there is a note about what others see. It has to stay true.
  await arjun.types('me.name', `Arjun ${DOUBTFUL}`)
  await arjun.taps('me.save')
  await expect.poll(said).toContain('Others go on seeing your name, city and picture from before')
  await arjun.taps('picture.take-away')
  await arjun.sees('picture.taken-away')
  await expect.poll(said).toContain('Others go on seeing your name and city from before')
  expect(await said()).not.toContain('city and picture')
  expect(await arjun.isThere('face.picture')).toBe(false)
  await told('Arjun', 'has taken it away')
  // Paati's page is still open, and nobody touched it.
  await faces(paati).toBe(0)
  expect(await paati.isThere('face.picture')).toBe(false)
  await told('Kamala', 'sees the letter again')
}, 120_000)
