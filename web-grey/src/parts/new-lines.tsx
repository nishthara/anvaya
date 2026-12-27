import { useLanguage } from '../copy'
import { Link } from '../router'
import type { NewLine } from '../whats-new'

export interface LineProps extends NewLine {
  key: string
  /** Only its place is left. */
  isGone: boolean
}

/** Each new thing in one line, without what was written. */
export function NewLines({ lines }: { lines: LineProps[] }) {
  return (
    <ul className="lines">
      {lines.map(({ key, to, step, title, where, isGone }) => (
        <li key={key}>
          <Link to={to} className={`row${isGone ? ' its-place' : ''}`} data-step={isGone ? undefined : step}>
            <span className="grow">
              <b>{title}</b>
              <br />
              <span className="small soft">{where}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** From home to all of it. */
export function MoreNew() {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <Link to="/new" className="plain" lang={langs.everythingNew.open} data-step="home.more">
      {copy.everythingNew.open}
    </Link>
  )
}
