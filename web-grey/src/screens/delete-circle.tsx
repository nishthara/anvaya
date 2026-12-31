import type { CircleId } from '@anvaya/shared'
import { useState } from 'react'
import { useDeleteCircle } from '../../../web/src/flows'
import type { DeleteCircleState } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Field } from '../parts/fields'
import { NotNow, Page } from '../parts/page'
import { Link } from '../router'

type Flow = ReturnType<typeof useDeleteCircle>[1]
type Asking = Extract<DeleteCircleState, { show: 'ask' }>

/** For whoever runs it. All that goes is said before, and never that it is empty. */
export function DeleteCircleScreen({ circleId }: { circleId: CircleId }) {
  const [state, flow] = useDeleteCircle(circleId)
  if (state.show === 'deleted') return <Deleted name={state.name} />
  if (state.show !== 'ask') return <NotNow show={state.show} again={() => void flow.open()} />
  return <Ask asked={state} flow={flow} back={`/circles/${circleId}/care`} />
}

function Ask({ asked, flow, back }: { asked: Asking; flow: Flow; back: string }) {
  const [{ words, langs }] = useLanguage()
  const [copy, lang] = [words.deleteCircle, langs.deleteCircle]
  const [typed, setTyped] = useState({ name: '', password: '' })
  const { name: circle, needs, provesBy, isWorking, trouble } = asked
  const given = provesBy === 'password' ? typed : { name: typed.name }
  return (
    <Page title={copy.title({ circle })} heading={<span lang={lang.title}>{copy.title({ circle })}</span>} back={back}>
      <WhatGoes days={asked.keptForDays} />
      <form
        className="col grow"
        onSubmit={(event) => {
          event.preventDefault()
          void flow.remove(needs === 'yes' ? undefined : given)
        }}
      >
        {needs === 'name_and_proof' && (
          <Proof
            circle={circle}
            asksPassword={provesBy === 'password'}
            typed={typed}
            change={(more) => {
              setTyped({ ...typed, ...more })
            }}
          />
        )}
        <p role="alert" lang={trouble ? lang.trouble[trouble] : undefined} data-step="delete.trouble">
          {trouble && copy.trouble[trouble]}
        </p>
        <Link to={back} className="big end" lang={lang.no}>
          {copy.no}
        </Link>
        <button className="plain" type="submit" disabled={isWorking} lang={lang.yes} data-step="delete.yes">
          {copy.yes}
        </button>
      </form>
    </Page>
  )
}

function WhatGoes({ days }: { days: number | null }) {
  const [{ words, langs }] = useLanguage()
  const [copy, lang] = [words.deleteCircle, langs.deleteCircle]
  return (
    <>
      <p lang={lang.goes}>{copy.goes}</p>
      {days === null ? (
        <p lang={lang.backAnyTime}>{copy.backAnyTime}</p>
      ) : (
        <p lang={lang.back}>{copy.back({ days: String(days) })}</p>
      )}
      <p lang={lang.ends}>{copy.ends}</p>
      <p lang={lang.keeps}>{copy.keeps}</p>
      <p lang={lang.repliesGo}>{copy.repliesGo}</p>
    </>
  )
}

interface Typed {
  name: string
  password: string
}
interface ProofProps {
  circle: string
  asksPassword: boolean
  typed: Typed
  change: (more: Partial<Typed>) => void
}
function Proof({ circle, asksPassword, typed, change }: ProofProps) {
  const [{ words, langs }] = useLanguage()
  const [copy, lang] = [words.deleteCircle, langs.deleteCircle]
  return (
    <>
      <Field
        label={copy.name({ circle })}
        labelLang={lang.name}
        required
        autoComplete="off"
        value={typed.name}
        change={(name) => {
          change({ name })
        }}
        step="delete.name"
      />
      {asksPassword && (
        <Field
          label={copy.password}
          labelLang={lang.password}
          type="password"
          autoComplete="current-password"
          required
          value={typed.password}
          change={(password) => {
            change({ password })
          }}
          step="delete.password"
        />
      )}
    </>
  )
}

function Deleted({ name }: { name: string }) {
  const [{ words, langs }] = useLanguage()
  const [copy, lang] = [words.deleteCircle, langs.deleteCircle]
  return (
    <Page title={copy.done({ circle: name })} heading={<span lang={lang.done}>{copy.done({ circle: name })}</span>}>
      <p lang={lang.whereBack}>{copy.whereBack}</p>
      <Link to="/me/deleted-circles" className="plain" lang={langs.deletedCircles.title} data-step="deleted.open">
        {words.deletedCircles.title}
      </Link>
      <Link to="/" className="big end" data-step="delete.done">
        {words.sent.done}
      </Link>
    </Page>
  )
}
