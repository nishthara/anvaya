import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { LanguageFile } from '../../web/src/flows/words'

/**
 * The files that the globe may offer: what a fluent reader has checked, and what the owners let people use before that.
 * `isTried` is UNCHECKED_LANGUAGES=yes, which also shows the others, for a film or a test.
 */
export function offeredIn(folder: string, isTried = process.env.UNCHECKED_LANGUAGES === 'yes'): string[] {
  const files = existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.json')) : []
  return isTried ? files : files.filter((file) => mayBeUsed(readFileSync(join(folder, file), 'utf8')))
}

function mayBeUsed(text: string): boolean {
  const { byAi } = JSON.parse(text) as LanguageFile
  return byAi.checked !== null || byAi.offeredUnread !== undefined
}
