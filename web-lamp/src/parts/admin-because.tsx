import type { AdminRecord } from '@anvaya/shared'
import type { Because } from '../../../web/src/flows'
import { useLanguage } from '../copy'

const REASONS: Because[] = ['police_report', 'court_order', 'child_in_danger'] satisfies AdminRecord['because'][]

interface Props {
  isWorking: boolean
  choose: (because: Because) => Promise<void>
}

/** Why an admin asks who somebody is. It is written down. */
export function BecauseChips({ isWorking, choose }: Props) {
  const [{ words: copy }] = useLanguage()
  return REASONS.map((because) => (
    <button
      key={because}
      className="choice"
      disabled={isWorking}
      onClick={() => void choose(because)}
      data-step="admin.because"
    >
      {copy.admin.because[because]}
    </button>
  ))
}
