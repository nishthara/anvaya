import { expect } from 'vitest'
import { must } from '../../support/people'
import { createMemory } from '../../support/memories'
import { writes } from '../../support/timelines'
import { arjunAndPaati, fitsLargeLetters } from './family'
import { choosesPicture } from './pictures'
import { movesIn, watchesMoves } from './moves'
import type { Played } from './two-phones'

type Phone = Played['arjun']
const text = async ({ tab }: Phone) => String(await tab.run('document.body.innerText'))
const topOf = ({ tab }: Phone, step: string) =>
  tab.run(`Math.round(document.querySelector('[data-step="${step}"]').getBoundingClientRect().top + window.scrollY)`)
const HOUSE = 'That is the house in Thanjavur'

/** Kamala says and writes something in one reply, with a photo and a page, Arjun hears it and answers, and each is taken away again. */
export async function repliesToEachOther(play: Played): Promise<void> {
  const { origin, arjun, other: kamala, told } = play
  const { call, circle } = await arjunAndPaati(play)
  const photo = await writes(call, 'The old photo', [circle])
  const at = `${origin}/posts/${photo}?in=${circle.id}`

  await watchesMoves(arjun.tab)
  await arjun.open(at)
  await arjun.sees('replies.reply')
  await arjun.sees('thing.take-away')
  const before = await topOf(arjun, 'thing.take-away')

  // Her voice and her words go together, to this one circle.
  await kamala.open(at)
  await kamala.taps('replies.reply')
  expect(await kamala.says('reply.who')).toBe(`It goes under this, in ${circle.name}.`)
  await kamala.taps('reply.record')
  await kamala.sees('reply.stop')
  await new Promise((over) => setTimeout(over, 2500))
  await kamala.taps('reply.stop')
  await kamala.sees('reply.play-back')
  await kamala.taps('reply.way-write')
  await kamala.types('reply.words', HOUSE)
  // A photo has a place for words beside it, and they are the same ones.
  await kamala.taps('reply.way-picture')
  await kamala.tab.run(choosesPicture('reply.choose-picture'))
  await kamala.sees('reply.file')
  await expect.poll(() => kamala.tab.run(`document.querySelector('[data-step="reply.words"]').value`)).toBe(HOUSE)
  await told('Kamala', 'has chosen a photo for her reply')
  await kamala.taps('reply.way-page')
  await kamala.tab.run(choosesPicture('reply.choose-page', '#663'))
  await kamala.sees('reply.file')
  expect(await kamala.says('reply.goes-along')).toContain('your voice, your words, 1\u00a0photo, 1\u00a0page')
  await told('Kamala', 'has her voice, her words, a photo and a page in a reply')
  await fitsLargeLetters(kamala)
  await kamala.taps('reply.send')
  await kamala.sees('replies.one')
  expect(await text(kamala)).toContain(HOUSE)
  await told('Kamala', 'finds her reply under the photo')

  // Nothing moves under his finger until he asks for it.
  await expect.poll(() => arjun.isThere('replies.show-new'), { timeout: 20_000 }).toBe(true)
  expect(await topOf(arjun, 'thing.take-away')).toBe(before)
  expect(await text(arjun)).not.toContain(HOUSE)
  await arjun.taps('replies.show-new')
  await arjun.sees('replies.one')
  expect(await text(arjun)).toContain(HOUSE)
  await arjun.sees('thing.play')
  const pictures = `[...document.querySelectorAll('[data-step="replies.one"] [data-step="thing.file"]')]`
  await expect.poll(() => arjun.tab.run(`${pictures}.map(({ naturalWidth }) => naturalWidth)`)).toEqual([400, 400])
  await told('Arjun', 'reads it, can hear her, and sees her photo and her page')
  await fitsLargeLetters(arjun)

  await arjun.taps('replies.reply')
  await arjun.taps('reply.way-write')
  await arjun.types('reply.words', 'I climbed that tree')
  await arjun.taps('reply.send')
  await expect.poll(() => text(arjun)).toContain('I climbed that tree')
  await expect.poll(() => kamala.isThere('replies.show-new'), { timeout: 20_000 }).toBe(true)
  await kamala.taps('replies.show-new')
  await expect.poll(() => text(kamala)).toContain('I climbed that tree')

  expect(await movesIn(arjun.tab)).toEqual([])

  // He runs the circle, so he can take hers out, and she reads why it isn't there.
  await arjun.taps('replies.more')
  await arjun.sees('report.open')
  await arjun.taps('taking.runs')
  await told('Arjun', 'is asked before he takes it out')
  await arjun.taps('taking.yes')
  await arjun.sees('replies.gone')
  expect(await text(arjun)).not.toContain(HOUSE)
  await kamala.open(at)
  await kamala.sees('out.line')
  await told('Kamala', 'reads that hers is out of the circle')

  // His yes brings it back, and he reads that before he gives it.
  await arjun.open(`${origin}/me`)
  await arjun.taps('taken.open')
  expect(await arjun.says('taken.thing')).toContain('A reply from Kamala')
  expect(await arjun.says('taken.thing')).toContain('It then stands there again at once.')
  await told('Arjun', 'reads what his yes does')
  await arjun.taps('taken.allow')
  await expect.poll(async () => must(await call('seeTakenDown', {})).items).toEqual([])
  await kamala.open(at)
  await kamala.sees('replies.one')
  expect(await kamala.isThere('out.line')).toBe(false)
  await kamala.taps('replies.more')
  await kamala.taps('replies.delete')
  await kamala.taps('replies.yes-delete')
  expect(await kamala.says('replies.gone')).toBe('Deleted.')
  expect(await text(kamala)).not.toContain(HOUSE)

  // A memory has replies as well.
  const about = { title: 'Summer in Thanjavur', circleIds: [circle.id] }
  const memory = must(await createMemory(call, about)).id
  await kamala.open(`${origin}/memories/${memory}?in=${circle.id}`)
  await kamala.taps('replies.reply')
  await kamala.taps('reply.way-write')
  await kamala.types('reply.words', 'So hot it was')
  await kamala.taps('reply.send')
  await kamala.sees('replies.one')
  expect(await text(kamala)).toContain('So hot it was')
}
