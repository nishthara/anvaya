import type { ChangingMemory, CanBePutIn, MemoryTrouble } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Link } from '../router'

/** Who has one of their memories now. */
export function WhoHasIt({ who: { is, circles } }: Pick<ChangingMemory, 'who'>) {
  const [{ words: copy, langs }] = useLanguage()
  const { only_me, not_yet, shared, left } = copy.time.who
  const has = { only_me, not_yet, shared: circles.length > 0 ? shared({ names: circles }) : left }[is]
  return (
    <span className="small soft" lang={langs.time.who[is]}>
      {has}
    </span>
  )
}

/** Those about a change say that nothing has changed. */
const OF_A_CHANGE = [
  ...(['offline', 'signed_out', 'left_circle', 'look_again'] as const),
  ...(['check_needed', 'too_long', 'child_not_allowed', 'failed'] as const),
] as const
type OfAChange = (typeof OF_A_CHANGE)[number]
const isOfAChange = (why: MemoryTrouble): why is OfAChange => OF_A_CHANGE.some((one) => one === why)

/** Why a memory hasn't changed. */
export function WhyNot({ trouble }: { trouble: MemoryTrouble | null }) {
  const [{ words: copy, langs }] = useLanguage()
  if (trouble === null) return <p role="alert" />
  const said = isOfAChange(trouble)
    ? { text: copy.mine.trouble[trouble], lang: langs.mine.trouble[trouble] }
    : { text: copy.post.trouble[trouble], lang: langs.post.trouble[trouble] }
  return (
    <p role="alert" lang={said.lang}>
      {said.text}
    </p>
  )
}

/** Below a story, a post or a letter that they can open. */
export function PutIntoAMemory({ what: { kind, id } }: { what: CanBePutIn }) {
  const copy = useWords()
  return (
    <Link to={`/me/memory?${kind}=${id}`} className="plain" data-step="memory.put">
      {copy.memory.put}
    </Link>
  )
}
