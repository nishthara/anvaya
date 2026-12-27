import type { CircleId, Named } from '@anvaya/shared'
import type { ForOne } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Link } from '../router'

interface NotYetProps extends ForOne {
  circleName: (id: CircleId) => string | undefined
  /** What the one who shares it calls somebody. */
  callOf: (one: Named) => string | null | undefined
  sending: boolean
  allow: () => Promise<void>
  step: 'post.allow-child' | 'ask.allow-child'
}

/** Something for a child can't go to a circle yet. It says whose yes is missing, and takes their own. */
export function NotYet({ children, forChild, notAllowed, circleName, callOf, sending, allow, step }: NotYetProps) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const child = children.find(({ id }) => id === forChild)
  if (!child || notAllowed.length === 0) return null
  const { instead, yes } = copy.notYet
  return (
    <div className="card outlined" lang={langs.notYet.instead}>
      {notAllowed.map((one) => (
        <Missing key={one.circleId} one={one} child={child.name} circleName={circleName} callOf={callOf} />
      ))}
      {notAllowed.some(({ isUnconfirmed }) => isUnconfirmed) && (
        <Link
          to={`/children/${child.id}`}
          className="big quiet"
          lang={langs.notYet.toChild ?? tag}
          data-step="child.whose"
        >
          {copy.notYet.toChild({ name: child.name })}
        </Link>
      )}
      <p className="small soft">{instead}</p>
      {notAllowed.some(({ needsMyYes }) => needsMyYes) && (
        <button className="big" disabled={sending} onClick={() => void allow()} data-step={step}>
          {yes}
        </button>
      )}
    </div>
  )
}

interface MissingProps extends Pick<NotYetProps, 'circleName' | 'callOf'> {
  one: ForOne['notAllowed'][number]
  child: string
}
function Missing({
  one: { circleId, needsMyYes, waitsFor, isNew, isUnconfirmed },
  child: name,
  circleName,
  callOf,
}: MissingProps) {
  const [{ words: copy }] = useLanguage()
  const circle = circleName(circleId) ?? ''
  const called = (somebody: Named) => callOf(somebody) ?? copy.somebody
  return (
    <div className="col tight">
      {isNew?.person && <p>{copy.newHere.not({ who: called(isNew.person), name })}</p>}
      {isUnconfirmed && <p>{copy.places.whose.first.why({ circle, name })}</p>}
      {needsMyYes && (
        <p>
          {isNew?.person ? copy.newHere.means({ who: called(isNew.person), name }) : copy.notYet.mine({ name, circle })}
        </p>
      )}
      {waitsFor.length > 0 && <p>{copy.notYet.other({ circle, who: waitsFor.map(called) })}</p>}
    </div>
  )
}
