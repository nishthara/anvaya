import type { CircleId } from '@anvaya/shared'
import { useState } from 'react'
import { useDeleteCircle } from '../../../web/src/flows'
import type { DeleteCircleState } from '../../../web/src/flows'
import { Link } from '../../../web-grey/src/router'
import { useLanguage } from '../copy'
import { Field } from '../parts/fields'
import { NotNow, Page } from '../parts/page'

type Asked = Extract<DeleteCircleState, { show: 'ask' }>
interface Props {
  circleId: CircleId
  state: Asked
  flow: ReturnType<typeof useDeleteCircle>[1]
}

/** What goes, what comes back and what doesn't is said before, because it goes for everybody. */
export function DeleteCircleScreen({ circleId }: { circleId: CircleId }) {
  const [state, flow] = useDeleteCircle(circleId)
  if (state.show === 'deleted') return <Deleted name={state.name} />
  if (state.show !== 'ask') return <NotNow show={state.show} again={() => void flow.open()} />
  return <AreYouSure circleId={circleId} state={state} flow={flow} />
}

function AreYouSure({ circleId, state, flow }: Props) {
  const [{ words, langs }] = useLanguage()
  const copy = words.deleteCircle
  const { name: circle, needs, keptForDays: days, isWorking, trouble } = state
  // Never kept anywhere: a yes and a password are for now.
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const isTyped = needs === 'name_and_proof'
  const byPassword = isTyped && state.provesBy === 'password'
  return (
    <Page
      quiet
      title={copy.title({ circle })}
      heading={<span lang={langs.deleteCircle.title}>{copy.title({ circle })}</span>}
      back={`/circles/${circleId}/care`}
      scene={<p lang={langs.deleteCircle.goes}>{copy.goes}</p>}
    >
      <form
        className="stack roomy"
        lang={langs.deleteCircle.back}
        onSubmit={(event) => {
          event.preventDefault()
          void flow.remove(isTyped ? { name, ...(byPassword && { password }) } : undefined)
        }}
      >
        <div className="stack">
          <p>{days === null ? copy.backAnyTime : copy.back({ days })}</p>
          <p>{copy.ends}</p>
          <p>{copy.keeps}</p>
        </div>
        {isTyped && (
          <Field
            label={copy.name({ circle })}
            autoComplete="off"
            required
            value={name}
            change={setName}
            step="delete.name"
          />
        )}
        {byPassword && (
          <Field
            label={copy.password}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            change={setPassword}
            step="delete.password"
          />
        )}
        <p role="alert" lang={trouble ? langs.deleteCircle.trouble[trouble] : undefined} data-step="delete.trouble">
          {trouble && copy.trouble[trouble]}
        </p>
        <div className="stack act">
          <button className="press other" type="submit" disabled={isWorking} data-step="delete.yes">
            {copy.yes}
          </button>
          <Link to={`/circles/${circleId}/care`} className="word" data-step="delete.no">
            {copy.no}
          </Link>
        </div>
      </form>
    </Page>
  )
}

function Deleted({ name }: { name: string }) {
  const [{ words, langs }] = useLanguage()
  const copy = words.deleteCircle
  const title = copy.done({ circle: name })
  return (
    <Page
      quiet
      title={title}
      heading={
        <span lang={langs.deleteCircle.done} data-step="delete.done">
          {title}
        </span>
      }
      back="/"
    >
      <Link
        to="/me/deleted-circles"
        className="press other"
        lang={langs.deleteCircle.whereBack}
        data-step="deleted.open"
      >
        {copy.whereBack}
      </Link>
    </Page>
  )
}
