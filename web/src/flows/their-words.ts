import type { Turn, TurnId } from '@anvaya/shared'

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
