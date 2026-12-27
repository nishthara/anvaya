import { expect, it } from 'vitest'
import { ask, must, QUESTION } from '../support/people'
import { arjunAndPaati, fitsLargeLetters } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('deleting')

it('Arjun deletes a circle, it is gone from Paati’s phone at once, and he brings it back', async () => {
  const play = played()
  const { origin, arjun, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  // With something in it, a yes alone isn't enough.
  const { id: tellerId } = must(await paatiCall('seeProfile', {}))
  must(await ask(call, { circleId: circle.id, tellerId, question: QUESTION, withoutJoining: false }))
  const page = `${origin}/circles/${circle.id}`
  await paati.open(page)
  await paati.sees('circle.person')
  // Only whoever runs it can.
  expect(await paati.isThere('circle.delete')).toBe(false)
  await paati.taps('care.open')
  await paati.sees('care.leave')
  expect(await paati.isThere('circle.delete')).toBe(false)
  await paati.open(page)
  await paati.sees('circle.person')

  await arjun.open(page)
  await arjun.taps('care.open')
  await arjun.taps('circle.delete')
  await arjun.sees('delete.yes')
  await told('Arjun', 'reads all that goes')
  await fitsLargeLetters(arjun)
  await arjun.types('delete.name', circle.name)
  await arjun.types('delete.password', 'not-his-password')
  await arjun.taps('delete.yes')
  await arjun.sees('delete.trouble')
  await expect.poll(() => arjun.says('delete.trouble')).not.toBe('')
  expect(must(await call('seeCircles', {})).items).toHaveLength(1)

  await arjun.open(`${page}/delete`)
  await arjun.types('delete.name', circle.name)
  await arjun.types('delete.password', 'murukku-1996')
  await arjun.taps('delete.yes')
  await arjun.sees('delete.done')
  await told('Arjun', 'has deleted it')
  await expect.poll(() => paati.isThere('circle.person'), { timeout: 20_000 }).toBe(false)
  await told('Kamala', 'finds it gone')

  await arjun.taps('deleted.open')
  await arjun.sees('deleted.circle')
  expect(await arjun.says('deleted.circle')).toContain('Deleted for good on')
  await arjun.taps('deleted.bring-back')
  await arjun.sees('deleted.yes')
  await told('Arjun', 'is asked whether to bring it back')
  await arjun.taps('deleted.yes')
  await arjun.taps('deleted.back')
  await arjun.sees('circle.person')
  await paati.open(page)
  await paati.sees('circle.person')

  // Also from one's own page.
  await arjun.open(`${origin}/me`)
  await arjun.taps('deleted.open')
  await arjun.sees('deleted.none')
}, 180_000)
