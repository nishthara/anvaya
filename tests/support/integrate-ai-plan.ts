import type { Asker } from '../../scripts/integrate/ai/asker'
import { planFor } from '../../scripts/integrate/ai/plan'
import { askRound, newState } from '../../scripts/integrate/ai/round'
import type { State } from '../../scripts/integrate/ai/round'

/** What there is to read besides, unless a test says something else. */
const DOCUMENTS = { 'docs/FRONTEND.md': '### Rules of thumb for a design\n\nBuilding the screens.\n' }

export function designOf(files: Record<string, string>, name: 'grey' | 'app' = 'grey') {
  const grey = { folders: ['web-grey/src/'], joins: ['web-grey/src/app.tsx', 'web-grey/src/main.tsx'] }
  const app = { folders: ['web/src/screens/', 'web/src/components/'], joins: ['web/src/main.tsx'] }
  return { files, others: [], ...(name === 'grey' ? grey : app) }
}

/** A pull request that changes the whole design, or only what `changed` says. */
export function planOf(
  files: Record<string, string>,
  { more = {}, changed = Object.keys(files), name }: { more?: object; changed?: string[]; name?: 'grey' | 'app' } = {},
) {
  const design = designOf(files, name)
  return { design, plan: planFor({ design, files: { ...DOCUMENTS, ...more }, changed }) }
}

export const roundOf = (asker: Asker, files: Record<string, string>, state: State = newState(70, 'a'.repeat(40))) =>
  askRound({ asker, state, ...planOf(files) })
