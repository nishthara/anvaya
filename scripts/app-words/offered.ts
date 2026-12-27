import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { LanguageFile } from '../../web/src/flows/words'

/**
 * The files that the globe may offer: what a fluent reader has checked, and what the owners let people use before that.
 * `unchecked` is UNCHECKED_LANGUAGES: `yes` also shows the others, for a film or a test, and `no` only what was checked,
 * for tests that read an English sentence. Whoever has a profile in Tamil gets a page in Tamil otherwise.
 */
export function offeredIn(folder: string, unchecked = process.env.UNCHECKED_LANGUAGES): string[] {
  const files = existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.json')) : []
  if (unchecked === 'yes') return files
  return files.filter((file) => mayBeUsed(readFileSync(join(folder, file), 'utf8'), unchecked !== 'no'))
}

function mayBeUsed(text: string, isUnreadFine: boolean): boolean {
  const { byAi } = JSON.parse(text) as LanguageFile
  return byAi.checked !== null || (isUnreadFine && byAi.offeredUnread !== undefined)
}
