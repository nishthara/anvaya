import { useEffect, useState } from 'react'
import { useAdmin } from '../../../web/src/flows'
import type { AdminState } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { arrived } from '../dates'
import { AdminCasePage } from '../parts/admin-case'
import { AdminDoubt, AdminDoubts } from '../parts/admin-doubt'
import { AdminOrder } from '../parts/admin-order'
import { AdminRecords } from '../parts/admin-records'
import { AdminDid, AdminTroubleNote } from '../parts/admin-trouble'
import { Field } from '../parts/fields'
import { NothingHere } from '../parts/nothing-here'
import { NotNow, Page } from '../parts/page'
import { goTo } from '../router'

type Flow = ReturnType<typeof useAdmin>[1]
type Showing<K extends AdminState['show']> = Extract<AdminState, { show: K }>

/** For the two admins. Everybody else finds here what they find at any address that isn't there. */
export function AdminScreen() {
  const [state, flow] = useAdmin()
  const hasLeft = state.show === 'left'
  useEffect(() => {
    if (hasLeft) goTo('/', { instead: true })
  }, [hasLeft])
  if (state.show === 'left') return null
  return state.show === 'nothing_here' ? <NothingHere /> : <Shown state={state} flow={flow} />
}

function Shown({ state, flow }: { state: Exclude<AdminState, { show: 'left' | 'nothing_here' }>; flow: Flow }) {
  switch (state.show) {
    case 'loading':
    case 'offline':
    case 'failed':
      return <NotLoaded state={state} flow={flow} />
    case 'door':
      return <Door state={state} enter={flow.enter} />
    case 'cases':
      return <Cases state={state} flow={flow} />
    case 'case':
    case 'doubt':
    case 'order':
    case 'records':
      return <Opened state={state} flow={flow} />
  }
}

function NotLoaded({ state, flow }: { state: Showing<'loading' | 'offline' | 'failed'>; flow: Flow }) {
  const did = state.show !== 'loading' && state.did && <AdminDid what={state.did} />
  return <NotNow show={state.show} again={() => void flow.open()} did={did} />
}

/** What they opened from the list. */
function Opened({ state, flow }: { state: Showing<'case' | 'doubt' | 'order' | 'records'>; flow: Flow }) {
  switch (state.show) {
    case 'case':
      return <AdminCasePage key={state.one.id} state={state} flow={flow} />
    case 'doubt':
      return <AdminDoubt key={state.one.id} state={state} flow={flow} />
    case 'order':
      return <AdminOrder state={state} flow={flow} />
    case 'records':
      return <AdminRecords state={state} flow={flow} />
  }
}

function Door({ state, enter }: { state: Showing<'door'>; enter: Flow['enter'] }) {
  const [{ words: copy, langs }] = useLanguage()
  const [password, setPassword] = useState('')
  const words = copy.admin.door
  return (
    <Page title={words.title} heading={<span lang={langs.admin.door.title}>{words.title}</span>} back="/">
      <p className="soft" lang={langs.admin.door.text}>
        {state.isOver && words.over} {words.text}
      </p>
      <form
        className="col roomy grow"
        onSubmit={(event) => {
          event.preventDefault()
          setPassword('')
          void enter(password)
        }}
        lang={langs.admin.door.password}
      >
        {state.provesBy === 'password' ? (
          <Field
            label={words.password}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            change={setPassword}
            step="admin.password"
          />
        ) : (
          <p className="small soft">{words.byPhone}</p>
        )}
        <AdminTroubleNote why={state.trouble} />
        <button className="big end" type="submit" disabled={state.isWorking} data-step="admin.enter">
          {words.enter}
        </button>
      </form>
    </Page>
  )
}

function Cases({ state, flow }: { state: Showing<'cases'>; flow: Flow }) {
  const [{ words: copy, langs, tag }] = useLanguage()
  const words = copy.admin
  const { cases, doubts, hasMore, isWorking, did, trouble } = state
  const isNothing = cases.length === 0 && doubts.every(({ decision }) => decision !== 'waiting')
  return (
    <Page title={words.title} heading={<span lang={langs.admin.title}>{words.title}</span>}>
      <AdminDid what={did} />
      <AdminTroubleNote why={trouble} />
      {isNothing && (
        <p className="soft" lang={langs.admin.none}>
          {words.none}
        </p>
      )}
      {cases.map((one) => (
        <button
          key={one.id}
          className="card"
          disabled={isWorking}
          onClick={() => void flow.choose(one.id)}
          lang={langs.admin.why.child}
          data-step="admin.case"
        >
          <b>{words.why[one.why]}</b>
          <span lang={one.kind === 'invitation' ? undefined : (langs.safety.things[one.kind] ?? tag)}>
            {one.kind === 'invitation' ? words.invitation : copy.safety.things[one.kind]}
          </span>
          <span className="small soft">{arrived(one.openedAt, copy.dates, tag)}</span>
        </button>
      ))}
      {hasMore && (
        <button className="big quiet" disabled={isWorking} onClick={() => void flow.more()} lang={langs.admin.older}>
          {words.older}
        </button>
      )}
      <AdminDoubts doubts={doubts} isWorking={isWorking} flow={flow} />
      <button className="big quiet end" onClick={flow.beginOrder} lang={langs.admin.order.open} data-step="admin.order">
        {words.order.open}
      </button>
      <button
        className="big quiet"
        onClick={() => void flow.seeRecords()}
        lang={langs.admin.records.title}
        data-step="admin.records"
      >
        {words.records.title}
      </button>
      <button className="plain" onClick={() => void flow.leave()} lang={langs.admin.leave} data-step="admin.leave">
        {words.leave}
      </button>
    </Page>
  )
}
