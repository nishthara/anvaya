import type { ClosedCircle } from '@anvaya/shared'
import { useState } from 'react'
import { useDeletedCircles } from '../../../web/src/flows'
import type { DeletedCirclesPage } from '../../../web/src/flows'
import { Link } from '../../../web-grey/src/router'
import { useLanguage } from '../copy'
import { NotNow, Page } from '../parts/page'

interface Props {
  page: DeletedCirclesPage
  bringBack: (circle: ClosedCircle) => void
}

/** A moment to come, by its day. */
const dayOf = (iso: string) => (tag: string) =>
  new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))

/** The circles they ran that are deleted, for as long as they can come back. */
export function DeletedCirclesScreen() {
  const [{ words, langs }] = useLanguage()
  const [state, flow] = useDeletedCircles()
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const copy = words.deletedCircles
  const { circles } = state.data
  return (
    <Page
      quiet
      title={copy.title}
      heading={<span lang={langs.deletedCircles.title}>{copy.title}</span>}
      back="/me"
      scene={
        circles.length === 0 ? (
          <p lang={langs.deletedCircles.none} data-step="deleted.none">
            {copy.none}
          </p>
        ) : (
          <p lang={langs.deletedCircles.text}>{copy.text}</p>
        )
      }
    >
      <WhatHappened did={state.data.did} />
      <ul className="lines">
        {circles.map((circle) => (
          <One
            key={circle.id}
            circle={circle}
            page={state.data}
            bringBack={({ id }) => {
              void flow.bringBack(id)
            }}
          />
        ))}
      </ul>
    </Page>
  )
}

function WhatHappened({ did }: Pick<DeletedCirclesPage, 'did'>) {
  const [{ words, langs }] = useLanguage()
  const copy = words.deletedCircles
  const why = did && did.is !== 'working' && did.is !== 'back' ? did.is : null
  return (
    <>
      <p role="status">
        {did?.is === 'back' && (
          <Link to={`/circles/${did.id}`} className="press" lang={langs.deletedCircles.done} data-step="deleted.back">
            {copy.done({ circle: did.name })}
          </Link>
        )}
      </p>
      <p role="alert" lang={why ? langs.deletedCircles.trouble[why] : undefined} data-step="deleted.trouble">
        {why && copy.trouble[why]}
      </p>
    </>
  )
}

function One({ circle, page: { did }, bringBack }: Props & { circle: ClosedCircle }) {
  const [{ words, langs }] = useLanguage()
  const [isAsking, setIsAsking] = useState(false)
  const { until, bringBack: open, sure } = words.deletedCircles
  const { name, goneForGoodAt } = circle
  const turn = () => {
    setIsAsking(!isAsking)
  }
  return (
    <li className="stack tight" lang={langs.deletedCircles.bringBack} data-step="deleted.circle">
      <b className="sign">{name}</b>
      {goneForGoodAt !== null && <span className="soft">{until({ date: dayOf(goneForGoodAt) })}</span>}
      {isAsking ? (
        <div role="group" aria-label={sure.title({ circle: name })} className="plainly">
          <b>{sure.title({ circle: name })}</b>
          <p>{sure.who}</p>
          <p>{sure.children}</p>
          <button
            className="press"
            disabled={did?.is === 'working'}
            onClick={() => {
              bringBack(circle)
            }}
            data-step="deleted.yes"
          >
            {sure.yes}
          </button>
          <button className="word" onClick={turn}>
            {sure.no}
          </button>
        </div>
      ) : (
        <button className="press other" onClick={turn} data-step="deleted.bring-back">
          {open}
        </button>
      )}
    </li>
  )
}
