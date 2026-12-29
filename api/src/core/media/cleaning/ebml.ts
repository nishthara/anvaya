import { bytesOf, joined, numberAt, Unclean } from './bytes'
import type { Bytes } from './bytes'

/** WebM files are elements, some with more elements inside. */
export interface Element {
  id: number
  /** Null when whoever wrote it didn't know yet. */
  size: number | null
  /** The bytes that said all this. */
  header: Bytes
}

/** A piece of the clean copy, or null when the next piece of the file is needed first. */
export type Step = Bytes | null
/** Waits for nothing by itself, because a recording has many thousands of parts, and each wait costs time. */
export type Steps<Found = void> = Generator<Step, Found, undefined>

/** Reads a file a little at a time, and always knows how far it has come. */
export interface Source {
  at: () => number
  /** Only for a little, because it is kept in memory. */
  take: (count: number) => Steps<Bytes>
  /** Hands over that many bytes as they arrive. */
  pass: (count: number) => Steps
  /** Lets that many bytes go by. */
  skip: (count: number) => Steps
  /** What has come of the file, and wasn't taken yet. */
  held: () => Bytes
  /** The next piece of the file, after a step said that it needs one. */
  add: (piece: Bytes) => void
}

/** As much as one page of an Ogg. */
const MOST_TAKEN = 0xffff

export function createSource(): Source {
  let [at, held]: [number, Bytes] = [0, new Uint8Array()]

  function* next(most: number): Steps<Bytes> {
    while (held.length === 0) yield null
    const piece = held.subarray(0, most)
    held = held.subarray(piece.length)
    at += piece.length
    return piece
  }

  function* pass(count: number): Steps {
    for (let left = count; left > 0;) {
      const piece = yield* next(left)
      left -= piece.length
      yield piece
    }
  }

  return {
    at: () => at,
    held: () => held,
    pass,
    *skip(count) {
      for (let left = count; left > 0;) left -= (yield* next(left)).length
    },
    add(piece) {
      held = piece
    },
    *take(count) {
      if (count > MOST_TAKEN) throw new Unclean()
      const pieces: Bytes[] = []
      for (let left = count; left > 0;) {
        const piece = yield* next(left)
        left -= piece.length
        pieces.push(piece)
      }
      return pieces.length === 1 && pieces[0] ? pieces[0] : joined(pieces)
    },
  }
}

/** The zeros a number begins with say how many bytes it has. */
const widthOf = (first = 0) => Math.clz32(first) - 23
const [MOST_ID, MOST_SIZE] = [4, 8]

export function* readElement(source: Source): Steps<Element> {
  // Nearly always all of it is here already, and then there is nothing to put together.
  if (source.held().length >= MOST_ID + MOST_SIZE) {
    const element = elementIn(source.held())
    yield* source.skip(element.header.length)
    return element
  }
  const id = yield* wholeNumber(source, MOST_ID)
  return elementIn(joined([id, yield* wholeNumber(source, MOST_SIZE)]))
}

function* wholeNumber(source: Source, most: number): Steps<Bytes> {
  const first = yield* source.take(1)
  const width = widthOf(first[0])
  if (width > most) throw new Unclean()
  return joined([first, yield* source.take(width - 1)])
}

function elementIn(bytes: Bytes): Element {
  const idWidth = widthOf(bytes[0])
  if (idWidth > MOST_ID) throw new Unclean()
  const sizeWidth = widthOf(bytes[idWidth])
  if (sizeWidth > MOST_SIZE) throw new Unclean()
  const end = idWidth + sizeWidth
  // All ones behind the zeros.
  const unknown = 0xff >> sizeWidth
  let size = (bytes[idWidth] ?? 0) & unknown
  let isUnknown = size === unknown
  for (let i = idWidth + 1; i < end; i += 1) {
    const digit = bytes[i] ?? 0
    size = size * 256 + digit
    isUnknown &&= digit === 0xff
  }
  return { id: numberAt(bytes, 0, idWidth), size: isUnknown ? null : size, header: bytes.subarray(0, end) }
}

/** The header of an element that players skip, for one that takes up this many bytes altogether. */
export function voidHeader(total: number, header: number): { header: Bytes; left: number } {
  const width = Math.min(8, header - 1)
  const left = total - 1 - width
  const size = bytesOf(left, width)
  size[0] = (size[0] ?? 0) | (0x80 >> (width - 1))
  return { header: joined([Uint8Array.of(0xec), size]), left }
}
