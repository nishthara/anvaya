import type { CircleId, ClosedCircle } from '@anvaya/shared'
import { useState } from 'react'
import { useDeletedCircles } from '../../../web/src/flows'
import type { DeletedCirclesPage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { dayOf } from '../dates'
import { NotNow, Page } from '../parts/page'
import { Link } from '../router'

/** Those that they ran, until the day each goes for good. */
export function DeletedCirclesScreen() {
  const [{ words, langs }] = useLanguage()
  const [copy, lang] = [words.deletedCircles, langs.deletedCircles]
  const [state, flow] = useDeletedCircles()
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { circles, did } = state.data
  const isNone = circles.length === 0
  return (
    <Page title={copy.title} heading={<span lang={lang.title}>{copy.title}</span>} back="/me">
      {isNone ? (
        <p className="soft" lang={lang.none} data-step="deleted.none">
          {copy.none}
        </p>
      ) : (
        <p lang={lang.text}>{copy.text}</p>
      )}
      <Did did={did} />
      <ul className="col">
        {circles.map((circle) => (
          <One
            key={circle.id}
            circle={circle}
            isWorking={did?.is === 'working'}
            bringBack={(id) => void flow.bringBack(id)}
          />
        ))}
      </ul>
    </Page>
  )
}

function Did({ did }: Pick<DeletedCirclesPage, 'did'>) {
  const [{ words, langs }] = useLanguage()
  const [copy, lang] = [words.deletedCircles, langs.deletedCircles]
  if (!did || did.is === 'working') return null
  if (did.is !== 'back') {
    return (
      <p role="alert" lang={lang.trouble[did.is]} data-step="deleted.trouble">
        {copy.trouble[did.is]}
      </p>
    )
  }
  return (
    <Link to={`/circles/${did.id}`} className="big" lang={lang.done} data-step="deleted.back">
      {copy.done({ circle: did.name })}
    </Link>
  )
}

interface OneProps {
  circle: ClosedCircle
  isWorking: boolean
  bringBack: (id: CircleId) => void
}
function One({ circle: { id, name, goneForGoodAt }, isWorking, bringBack }: OneProps) {
  const [{ words, langs }] = useLanguage()
  const [copy, lang] = [words.deletedCircles, langs.deletedCircles]
  const [isAsking, setIsAsking] = useState(false)
  const turn = () => {
    setIsAsking(!isAsking)
  }
  return (
    <li className="card" data-step="deleted.circle">
      <b>{name}</b>
      {goneForGoodAt !== null && (
        <span className="small soft" lang={lang.until}>
          {copy.until({ date: dayOf(goneForGoodAt) })}
        </span>
      )}
      {isAsking ? (
        <>
          <p lang={lang.sure.title}>{copy.sure.title({ circle: name })}</p>
          <p lang={lang.sure.who}>{copy.sure.who}</p>
          <p lang={lang.sure.children}>{copy.sure.children}</p>
          <button
            className="big"
            disabled={isWorking}
            onClick={() => {
              bringBack(id)
            }}
            lang={lang.sure.yes}
            data-step="deleted.yes"
          >
            {copy.sure.yes}
          </button>
          <button className="plain" onClick={turn} lang={lang.sure.no}>
            {copy.sure.no}
          </button>
        </>
      ) : (
        <button className="big quiet" onClick={turn} lang={lang.bringBack} data-step="deleted.bring-back">
          {copy.bringBack}
        </button>
      )}
    </li>
  )
}
