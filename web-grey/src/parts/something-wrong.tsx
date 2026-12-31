import type { MemberTag, Named, SafetyThing } from '@anvaya/shared'
import { useLanguage } from '../copy'
import { Link } from '../router'

interface SomethingWrongProps {
  what: SafetyThing
  by: Named
  me: { id: string }
  /** Where a question and its story are on one page, each says which it is about. */
  says?: 'open' | 'openQuestion' | 'openStory'
}

/** Beside anything that somebody else shared. It has a page of its own, because the thing is gone for them afterwards. */
export function SomethingWrong({ what: { kind, id }, by, me, says = 'open' }: SomethingWrongProps) {
  const [{ words: copy, langs }] = useLanguage()
  if (by.personId === me.id) return null
  return (
    <Link to={reportOf({ kind, id })} className="plain small" lang={langs.report[says]} data-step="report.open">
      {copy.report[says]}
    </Link>
  )
}

interface WrongNameProps {
  kind: 'person' | 'circle' | 'thread'
  id: string
  /** Of somebody. One report that a picture is about a child already reaches the admins, and one of a name doesn't. */
  hasPicture?: boolean
}
/** Of a circle, of somebody in it, or the title of a story. */
export function WrongName({ kind, id, hasPicture = false }: WrongNameProps) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <Link
      to={reportOf({ kind, id, hasPicture })}
      className="plain small"
      lang={langs.report.openName[kind]}
      data-step={`report.${kind}`}
    >
      {copy.report.openName[kind]}
    </Link>
  )
}

/** Of what somebody is called in one circle. */
export function WrongTag({ tag: { id } }: { tag: MemberTag }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <Link to={reportOf({ kind: 'tag', id })} className="plain small" lang={langs.tag.wrong} data-step="report.tag">
      {copy.tag.wrong}
    </Link>
  )
}

export const reportOf = ({ kind, id, hasPicture = false }: SafetyThing & { hasPicture?: boolean }) =>
  `/report?${new URLSearchParams({ [kind]: id, ...(hasPicture && { picture: 'yes' }) }).toString()}`
