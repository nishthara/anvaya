import { expect, it } from 'vitest'
import { must } from '../support/people'
import { mark } from '../support/safety'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('letter-and-help')

it('whoever writes to one person that they aren’t well sees whom to call, and nobody who looks on learns of it', async () => {
  const play = played()
  const { origin, arjun, told } = play
  const { circle, paati } = await arjunAndPaati(play)
  const her = must(await paati('seeProfile', {}))
  await arjun.open(`${origin}/post?circle=${circle.id}&person=${her.id}`)
  await arjun.taps('post.way-write')
  await arjun.types('post.words', `Today is a hard day for me. ${mark('self_harm', 0.9)}`)
  await arjun.taps('post.send')
  if (await arjun.isThere('post.agree')) await arjun.taps('post.agree')
  // The page after sending opens by itself.
  await arjun.sees('post.done')
  await arjun.sees('check.help')
  expect(await arjun.hasInSight('check.help')).toBe('all')
  await told('Arjun', 'is shown whom to call right after sending')

  await arjun.open(`${origin}/circles/${circle.id}`)
  expect(await arjun.says('circle.card')).toContain('Only for Paati')
  expect(await arjun.isThere('check.help')).toBe(false)
  expect(await arjun.tab.run(`document.querySelectorAll('.entry [role="status"]').length`)).toBe(0)
  await told('Arjun', 'has a closed letter in the circle')

  await arjun.taps('circle.card')
  await arjun.sees('check.help')
  expect(await arjun.hasInSight('check.help')).toBe('all')
  await told('Arjun', 'is shown whom to call on the letter’s own page')
}, 120_000)
