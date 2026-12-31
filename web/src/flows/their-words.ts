import type { Thread, Turn, TurnId } from '@anvaya/shared'

type Said = Pick<Turn, 'text' | 'readAloud'>

/** What to show of something said to them. `original` is what was typed, where AI put it into their language. */
export interface AsRead {
  text: string | null
  isByAi: boolean
  original: string | null
}
export function asRead({ text, readAloud }: Said): AsRead {
  if (!readAloud || readAloud.text === text) return { text, isByAi: false, original: null }
  return { text: readAloud.text, isByAi: true, original: text }
}

/** With only files, the text is for pages from before, and nobody said it. So no page here shows it or reads it aloud. */
export const asSaidIn = (thread: Thread): Thread => ({
  ...thread,
  turns: thread.turns.map((turn) => (turn.hasOnlyFiles ? { ...turn, text: null, readAloud: null } : turn)),
})

/** Never without a yes to AI, and not any more once it failed or has to wait for another day. */
export const isBeingMade = (turn: Pick<Turn, 'understanding'> | undefined): boolean =>
  turn?.understanding?.status === 'waiting'

/** Words in their language that come while a page is open wait until it is opened again: longer ones would move what is below. */
export function createAsOpened(): (turn: Turn) => Turn {
  const had = new Map<TurnId, boolean>()
  return (turn) => {
    if (!had.has(turn.id)) had.set(turn.id, turn.readAloud !== null)
    return had.get(turn.id) ? turn : { ...turn, readAloud: null }
  }
}

/** Whoever else was asked the same may have it in their language, and the page shows only one of the two. */
export function withTheirs(question: Turn, all: Turn[]): Turn {
  const theirs = all.find(({ kind, text, readAloud }) => kind === 'question' && text === question.text && readAloud)
  return question.text === null || !theirs ? question : { ...question, readAloud: theirs.readAloud }
}

/** After a tap at the end of the page: what it shows further up comes into sight, and a screen reader reads it. */
export function showsAndReads(show: () => void, words: { current: HTMLElement | null }): void {
  show()
  requestAnimationFrame(() => words.current?.focus())
}
