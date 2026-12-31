import { expect } from 'vitest'
import { leaveCircle } from '../../support/circles'
import { seeLetter, writeTo, writeToAll } from '../../support/letters'
import type { Call } from '../../../web/src/api/client'
import { must } from '../../support/people'
import { readsUnder, under } from '../../support/replies'
import { arjunAndPaati, fitsLargeLetters } from './family'
import type { Played } from './two-phones'

type Phone = Played['arjun']
const text = async ({ tab }: Phone) => String(await tab.run('document.body.innerText'))

const arrives = (call: Call, letterId: string) =>
  expect.poll(async () => (await seeLetter(call, letterId)).ok, { timeout: 20_000 }).toBe(true)

/** Paati answers a letter that only she reads, Arjun finds that at home and answers, and both are gone with their copies. */
export async function answersALetter(play: Played): Promise<void> {
  const { origin, arjun, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const her = must(await paatiCall('seeProfile', {}))
  const { id } = must(await writeTo(call, circle, { id: her.id }, 'Do you remember the well?'))
  await arrives(paatiCall, id)

  await paati.open(`${origin}/circles/${circle.id}`)
  await paati.taps('circle.card')
  await paati.taps('replies.reply')
  expect(await paati.says('reply.who')).toBe(`It goes under this, in ${circle.name}.`)
  await paati.taps('reply.way-write')
  await paati.types('reply.words', 'Your grandfather dug it')
  await paati.taps('reply.send')
  await paati.sees('replies.one', 'Your grandfather dug it')
  await told('Kamala', 'finds her answer under the letter')
  await fitsLargeLetters(paati)

  // At home he reads who replied, and never what.
  await arjun.open(origin)
  await expect.poll(() => arjun.isThere('home.new-reply'), { timeout: 20_000 }).toBe(true)
  expect(await arjun.says('home.new-reply')).toMatch(/replied/u)
  expect(await text(arjun)).not.toContain('dug it')
  await arjun.taps('home.new-reply')
  await arjun.sees('replies.one', 'Your grandfather dug it')
  await told('Arjun', 'is where the answer to his letter stands')
  await arjun.open(`${origin}/circles/${circle.id}`)
  expect(await arjun.says('circle.card')).toMatch(/Your letter[^]*replied[^]*Only for Paati/u)

  // Whoever finds the letter by itself, in no circle, finds the same.
  await arjun.open(`${origin}/letters/${id}`)
  await arjun.taps('replies.reply')
  await arjun.taps('reply.way-write')
  await arjun.types('reply.words', 'With his own hands')
  await arjun.taps('reply.send')
  await arjun.sees('replies.one', 'With his own hands')
  await fitsLargeLetters(arjun)

  // Once she has left, he still reads what she said, and there is nobody to answer.
  must(await leaveCircle(paatiCall, circle))
  await arjun.open(`${origin}/letters/${id}`)
  await arjun.sees('replies.one', 'Your grandfather dug it')
  expect(await arjun.isThere('replies.reply')).toBe(false)
  await told('Arjun', 'still reads what she said, once she has left')
  await paati.open(`${origin}/letters/${id}`)
  await paati.sees('thing.take-away')
  expect(await paati.isThere('replies.reply')).toBe(false)
  expect(await text(paati)).not.toContain('dug it')

  // One to everybody has a place for answers too.
  const all = must(await writeToAll(call, circle, 'To all of you')).id
  await arjun.open(`${origin}/letters/${all}`)
  await arjun.sees('thing.take-away')
  expect(await readsUnder({ call }, circle, under('letter', all))).toEqual([])
}
