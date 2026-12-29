import { createHook } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { clean, Unclean } from '../../api/src/core/media/cleaning'
import { join } from '../support/made/bytes'
import type { Bytes } from '../support/made/bytes'
import { mp4 } from '../support/made/mp4'
import { SOUND_TYPES, SPOKEN } from '../support/made/sound'
import { TRICKS } from '../support/made/tricks'
import { VOICES } from '../support/made/voices'
import { webm } from '../support/made/webm'

type Kind = 'voice' | 'video'
interface Sample {
  kind: Kind
  type: string
  file: Bytes
}
const cut = (file: Bytes, bytes: number) => file.slice(0, file.length - bytes)

/** Every kind of sound and film that phones send, whole, long, cut off, and with something behind it. */
const SAMPLES: Record<string, () => Sample> = {
  ...Object.fromEntries(
    SOUND_TYPES.flatMap((type) => {
      const all: [string, () => Bytes][] = [
        ['', () => SPOKEN[type]({})],
        [' of a minute', () => SPOKEN[type]({ minutes: 1 })],
        [' that lies about its length', () => SPOKEN[type]({ minutes: 0.2, lies: true })],
        [' cut off', () => cut(SPOKEN[type]({}), 5)],
        [' with more behind it', () => join(SPOKEN[type]({}), 'more')],
      ]
      return all.map(([what, file]) => [type + what, () => ({ kind: 'voice', type, file: file() })])
    }),
  ),
  ...Object.fromEntries(
    Object.entries(VOICES).map(([type, file]) => [`short ${type}`, () => ({ kind: 'voice', type, file: file() })]),
  ),
  ...Object.fromEntries(
    Object.entries(TRICKS).map(([what, [type, file]]) => [what, () => ({ kind: 'voice', type, file: file() })]),
  ),
  'a film as WebM': () => ({ kind: 'video', type: 'video/webm', file: webm() }),
  'a film as WebM, while it is recorded': () => ({ kind: 'video', type: 'video/webm', file: webm({ live: true }) }),
  'a film as WebM, cut off': () => ({ kind: 'video', type: 'video/webm', file: cut(webm(), 5) }),
  'a film as MP4': () => ({ kind: 'video', type: 'video/mp4', file: mp4() }),
  'a film sent as a voice': () => ({ kind: 'voice', type: 'audio/webm', file: webm() }),
  'a voice sent as a film': () => ({ kind: 'video', type: 'video/webm', file: webm({ sound: true }) }),
}

/** Storage hands a file over in pieces of any size. */
function inPieces(file: Bytes, piece: number) {
  const read = (from: number, to: number) => {
    let at = from
    const content = new ReadableStream<Bytes>({
      pull(out) {
        if (at >= to) {
          out.close()
          return
        }
        out.enqueue(file.slice(at, Math.min(to, at + piece)))
        at += piece
      },
    })
    return Promise.resolve(content)
  }
  return { size: file.length, read }
}

/** The clean copy as a fingerprint, how big it is, and how long it lasts. */
async function cleaned({ kind, type, file }: Sample, piece: number): Promise<string> {
  try {
    const { content, heard } = await clean(kind, type, inPieces(file, piece))
    const bytes = new Uint8Array(await new Response(content).arrayBuffer())
    const print = createHash('sha256').update(bytes).digest('hex').slice(0, 16)
    return `${print} ${String(bytes.length)} ${String(heard.ms)}`
  } catch (error) {
    if (error instanceof Unclean) return 'refused'
    throw error
  }
}

/** Written down on 29 December 2026, before cleaning went faster. A change here changes what others see of a file. */
const AS_BEFORE: Record<string, string> = {
  'audio/webm': 'c709c1d0e4d2c702 374 600',
  'audio/webm of a minute': '93e80446956bb560 11281 60000',
  'audio/webm that lies about its length': '4055cc2b82e08a51 2474 12000',
  'audio/webm cut off': 'refused',
  'audio/webm with more behind it': 'refused',
  'audio/ogg': '454376584c5b93e0 221 600',
  'audio/ogg of a minute': 'aabfe6b1df27ac1d 3299 60000',
  'audio/ogg that lies about its length': 'b13102d69be83ef3 791 12000',
  'audio/ogg cut off': 'refused',
  'audio/ogg with more behind it': 'refused',
  'audio/mpeg': '8fbec60bbb043b40 868 648',
  'audio/mpeg of a minute': '68d6e6c9ceccf0b9 60268 60048',
  'audio/mpeg that lies about its length': 'f3f73ff73d3d84ae 12259 12024',
  'audio/mpeg cut off': '946ed37db3847c8c 863 648',
  'audio/mpeg with more behind it': 'a4aaedebab0f5d6d 872 648',
  'audio/wav': 'ed521376acf639f7 4844 600',
  'audio/wav of a minute': 'd9143b1f28e67d71 480044 60000',
  'audio/wav that lies about its length': 'b5267368e2c484bc 96044 12000',
  'audio/wav cut off': '68a50219c90c3cf5 4840 599.375',
  'audio/wav with more behind it': 'ed521376acf639f7 4844 600',
  'audio/mp4': '9ef5d86e2587b4b2 531 640',
  'audio/mp4 of a minute': 'aa62d3c9f8c5a50c 2387 60032',
  'audio/mp4 that lies about its length': '5683916342875a60 887 12032',
  'audio/mp4 cut off': 'refused',
  'audio/mp4 with more behind it': 'refused',
  'short audio/webm': 'd198613f1197918c 396 20',
  'short audio/mp4': '9ef5d86e2587b4b2 531 640',
  'short audio/ogg': '454376584c5b93e0 221 600',
  'short audio/mpeg': '8fbec60bbb043b40 868 648',
  'short audio/wav': 'ed521376acf639f7 4844 600',
  'a WebM whose blocks write the number of their track in two bytes': '6c321a4604b1b4fe 540174 null',
  'a WebM with a second track of another kind': '1428cb8e33a272bb 43201863 null',
  'an MP4 that calls more frames one than AAC has room for': '99645696e48ba60b 85316 null',
  'an MP4 with MP3 in it, and settings of AAC': '9cdd05ac77131d38 2700516 null',
  'an MP4 that says it has seven channels, so that more frames fit in one': '1ce2d1d8da894663 85316 null',
  'an MP4 with settings twice': 'e2152260547845fe 84931 null',
  'an MP4 with its settings one box deeper': '9d4ed70c60099ccc 84916 null',
  'an MP4 that plays one minute again and again': '7970952b0b3c66f7 2956 null',
  'a film as WebM': '6a6664f99037be95 517 null',
  'a film as WebM, while it is recorded': 'a04bf1850ab9a7cd 399 null',
  'a film as WebM, cut off': 'refused',
  'a film as MP4': '4db140cb2494aeb7 1279 1000',
  'a film sent as a voice': 'refused',
  'a voice sent as a film': 'refused',
}

it('has a clean copy of every sample to compare with', () => {
  expect(Object.keys(AS_BEFORE)).toEqual(Object.keys(SAMPLES))
})

it.each(Object.entries(SAMPLES))('makes the same clean copy as ever, however it arrives: %s', async (name, make) => {
  const sample = make()
  const { length } = sample.file
  const pieces = [...(length > 20_000 ? [] : [1, 7]), ...(length > 1_000_000 ? [] : [1000]), 65_536]
  for (const piece of pieces)
    expect(await cleaned(sample, piece), `in pieces of ${String(piece)}`).toBe(AS_BEFORE[name])
})

it('waits only for the next piece of a recording, and not at each of its many thousand parts', async () => {
  const file = SPOKEN['audio/webm']({ minutes: 5 })
  let promises = 0
  const counting = createHook({
    init: (_id, type) => {
      if (type === 'PROMISE') promises += 1
    },
  }).enable()
  try {
    const { content } = await clean('voice', 'audio/webm', inPieces(file, 65_536))
    await new Response(content).arrayBuffer()
  } finally {
    counting.disable()
  }
  expect(promises).toBeLessThan(1000)
})
