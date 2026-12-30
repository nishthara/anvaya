import type { Picked, Writing } from './posting-state'

/** One thing that goes. `keys` are those of its files, and `seconds` is null for a recording that doesn't know. */
export type InIt =
  | { is: 'voice'; seconds: number | null }
  /** On one line, however they were written. */
  | { is: 'words'; words: string }
  | { is: Picked['kind']; keys: string[] }

export type InMessage = Pick<Writing, 'recorder' | 'words' | 'files'>

const KINDS = ['picture', 'video', 'page'] as const

/** All that goes, in an order that never changes. Show it whichever way of adding more is open. */
export function inMessage({ recorder, words, files }: InMessage): InIt[] {
  const written = words.trim().replaceAll(/\s+/gu, ' ')
  const keysOf = (kind: Picked['kind']) => files.filter((one) => one.kind === kind).map(({ key }) => key)
  return [
    ...(recorder.is === 'recorded' ? [{ is: 'voice' as const, seconds: recorder.seconds ?? null }] : []),
    ...(written === '' ? [] : [{ is: 'words' as const, words: written }]),
    ...KINDS.map((is) => ({ is, keys: keysOf(is) })).filter(({ keys }) => keys.length > 0),
  ]
}

interface CanTakeOut {
  recordAgain: () => void
  write: (words: string) => void
  remove: (key: string) => void
}

export function takeOut(flow: CanTakeOut, one: InIt): void {
  if (one.is === 'voice') flow.recordAgain()
  else if (one.is === 'words') flow.write('')
  else for (const key of one.keys) flow.remove(key)
}
