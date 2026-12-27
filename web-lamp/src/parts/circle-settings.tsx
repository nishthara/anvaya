import type { CircleId } from '@anvaya/shared'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { offWhile, useCircleSettings } from '../../../web/src/flows'
import type { CircleSettings } from '../../../web/src/flows'
import { dayOf } from '../../../web-grey/src/dates'
import { useLanguage, useWords } from '../copy'
import { Field } from './fields'
import { ListNotNow } from './page'
import { Sure } from './sure'

interface Props {
  page: CircleSettings
  flow: ReturnType<typeof useCircleSettings>[1]
}

interface PartProps {
  circleId: CircleId
  /** What stands below. It comes at the same time, or it would move under a finger. */
  children: ReactNode
}

/** Open invitations, the name, and keeping children out. Only for whoever runs the circle. */
export function CircleSettingsPart({ circleId, children }: PartProps) {
  const [state, flow] = useCircleSettings(circleId)
  if (state.show === 'loading') return null
  if (state.show !== 'ready') {
    // Somebody who no longer runs the circle has nothing to do here.
    const isBroken = state.show === 'offline' || state.show === 'failed'
    return (
      <>
        {isBroken && <ListNotNow show={state.show} again={() => void flow.open()} />}
        {children}
      </>
    )
  }
  return (
    <>
      <Invitations page={state.data} flow={flow} />
      <CircleName key={state.data.circle.name} page={state.data} flow={flow} />
      <WithoutChildren page={state.data} flow={flow} />
      {children}
    </>
  )
}

function Invitations({ page: { invitations, doing, isResting }, flow }: Props) {
  const [{ words, tag }] = useLanguage()
  const { invited } = words.care
  if (invitations.length === 0 && (doing.is === 'nothing' || doing.what !== 'takeBack')) return null
  return (
    <section className="stack">
      <h2>{invited.title}</h2>
      <ul className="lines">
        {invitations.map(({ id, name, expiresAt }) => (
          <li key={id} className="stack tight" data-step="care.invited">
            <b>{name}</b>
            <span className="soft">{invited.until({ date: dayOf(expiresAt)(tag) })}</span>
            <button
              className="word"
              {...offWhile({ isWorking: doing.is === 'working', isResting })}
              onClick={() => void flow.takeBack(id)}
              data-step="care.take-back"
            >
              {invited.takeBack}
            </button>
          </li>
        ))}
      </ul>
      <WhatCame doing={doing} what="takeBack" done={invited.done} step="care.taken-back" />
    </section>
  )
}

function CircleName({ page: { circle, doing, isResting }, flow }: Props) {
  const { care } = useWords()
  const [name, setName] = useState(circle.name)
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault()
        void flow.rename(name)
      }}
    >
      <Field label={care.name.label} required maxLength={100} value={name} change={setName} step="care.name" />
      <WhatCame doing={doing} what="rename" done={care.done} step="care.renamed" />
      <button
        className="press other"
        type="submit"
        {...offWhile({ isWorking: doing.is === 'working', isResting })}
        data-step="care.save-name"
      >
        {care.name.save}
      </button>
    </form>
  )
}

function WithoutChildren({ page: { circle, doing, isResting }, flow }: Props) {
  const [{ words, langs }] = useLanguage()
  const { withoutChildren: copy } = words.care
  const lang = langs.care.withoutChildren.title
  return (
    <section className="stack">
      {circle.withoutChildren ? (
        <label className="tick-box" lang={lang}>
          <input
            type="checkbox"
            checked
            {...offWhile({ isWorking: doing.is === 'working', isResting })}
            onChange={() => void flow.keepChildrenOut(false)}
            data-step="care.is-without-children"
          />
          <span>{copy.title}</span>
        </label>
      ) : (
        <Sure
          {...{ open: copy.title, title: copy.title, text: copy.text, yes: copy.yes, no: copy.no, lang }}
          more={<p>{copy.shelf}</p>}
          isWorking={doing.is === 'working'}
          isResting={isResting}
          act={() => void flow.keepChildrenOut(true)}
          steps={{ open: 'care.without-children', yes: 'care.yes-without-children' }}
        />
      )}
      <WhatCame doing={doing} what="withoutChildren" done={words.care.done} step="care.children-out" />
    </section>
  )
}

interface CameProps {
  doing: CircleSettings['doing']
  what: 'takeBack' | 'rename' | 'withoutChildren'
  done: string
  step: string
}
function WhatCame({ doing, what, done, step }: CameProps) {
  const { care } = useWords()
  if (doing.is === 'nothing' || doing.is === 'working' || doing.what !== what) return null
  if (doing.is === 'refused') return <p role="alert">{care.trouble[doing.why]}</p>
  return (
    <p role="status" data-step={step}>
      {done}
    </p>
  )
}
