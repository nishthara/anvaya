import { expect, it } from 'vitest'
import { must } from '../support/people'
import { createPost } from '../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { choosesPicture } from './support/pictures'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('face')

/** How many pictures of faces can really be seen, and not only stand in the page. */
const FACES = `[...document.querySelectorAll('[data-step="face.picture"]')].filter((one) => one.naturalWidth > 0).length`

it('Arjun chooses a picture, Paati sees it wherever Arjun stands, and it goes everywhere when Arjun takes it away', async () => {
  const all = played()
  const { arjun, other: paati, told } = all
  const { call, circle, paati: paatis } = await arjunAndPaati(all)
  const faces = (phone: typeof arjun) => expect.poll(() => phone.tab.run(FACES), { timeout: 20_000 })
  must(await createPost(call, { text: 'The first mango', circleIds: [circle.id] }))

  expect(await arjun.isThere('face.picture')).toBe(false)
  await arjun.taps('me.open')
  await arjun.sees('picture')
  expect(await arjun.isThere('picture.take-away')).toBe(false)
  await told('Arjun', 'has no picture, and only a letter')
  await arjun.tab.run(choosesPicture('picture.choose'))
  await arjun.sees('picture.kept')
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

  // Saving the name leaves it as it is.
  await arjun.taps('me.save')
  await arjun.sees('picture.take-away')
  await faces(arjun).toBe(1)
  await arjun.taps('picture.take-away')
  await arjun.sees('picture.taken-away')
  expect(await arjun.isThere('face.picture')).toBe(false)
  await told('Arjun', 'has taken it away')
  // Paati's page is still open, and nobody touched it.
  await faces(paati).toBe(0)
  expect(await paati.isThere('face.picture')).toBe(false)
  await told('Kamala', 'sees the letter again')
}, 120_000)
