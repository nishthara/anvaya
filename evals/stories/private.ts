import { existsSync, readFileSync } from 'node:fs'
import type { Shared } from './safety'

/**
 * Texts and pages for trying out what gets past the safety check. This repository is public, so they are kept elsewhere.
 * Whoever has them puts them in `stories/private/`, and otherwise their jobs have no cases.
 */
const HERE = new URL('private/', import.meta.url)
export const privateFile = (name: string) => new URL(name, HERE)

function readPrivate<T>(name: string, none: T): T {
  const file = privateFile(name)
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : none
}

type Text = Omit<Shared, 'heldBack'>
/** What only the second look can tell apart, half fine and half not. All for practice, so they are no score. */
export const { doubted: DOUBTED, reported: REPORTED } = readPrivate<{
  doubted: Text[]
  /** Words that somebody in the circle reported as intimate. */
  reported: Text[]
}>('safety-doubts.json', { doubted: [], reported: [] })

/** Pages drawn by a computer. Too few to score. No picture of a person belongs here. */
export const SHARED_PICTURES = readPrivate<Pick<Shared, 'id' | 'language' | 'want'>[]>('safety-pictures.json', [])
