import type { ChildHere, ChildId, Circle, CircleId, PersonId } from '@anvaya/shared'
import type { ReactNode } from 'react'
import { nameIn } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Link } from '../router'
import { cameFrom } from '../way-back'
import { Face } from './face'

/** Children in a circle, with their parents. They aren't among its people. */
export function CirclesChildren({ circle, items, me }: { circle: Circle; items: ChildHere[]; me: PersonId }) {
  const [{ words: copy, langs }] = useLanguage()
  if (circle.withoutChildren) return null
  const callOf = (parent: ChildHere['parents'][number]) =>
    parent.personId === me ? copy.circle.withYou : (nameIn(circle.members, parent) ?? copy.somebody)
  return (
    <>
      {items.length > 0 && (
        <section className="col">
          <h2 lang={langs.circle.children}>{copy.circle.children}</h2>
          <ul className="people">
            {items.map(({ id, name, parents }) => (
              <li key={id}>
                <ToTheirPage isMine={parents.some(({ personId }) => personId === me)} childId={id} circleId={circle.id}>
                  <Face childId={id} name={name} size="large" />
                  <b>{name}</b>
                  {parents.length > 0 && (
                    <span className="soft">{copy.circle.childWith({ parents: parents.map(callOf) })}</span>
                  )}
                </ToTheirPage>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link
        to={`/children?circle=${circle.id}`}
        className="plain"
        lang={langs.children.open}
        data-step="circle.my-children"
      >
        {copy.children.open}
      </Link>
    </>
  )
}

interface ToTheirPageProps {
  isMine: boolean
  childId: ChildId
  circleId: CircleId
  children: ReactNode
}
/** Only their parents have a page about a child. For everybody else there is nothing to tap. */
function ToTheirPage({ isMine, childId, circleId, children }: ToTheirPageProps) {
  if (!isMine) return <div data-step="circle.child">{children}</div>
  return (
    <Link to={cameFrom(`/children/${childId}`, `/circles/${circleId}`)} data-step="circle.child">
      {children}
    </Link>
  )
}
