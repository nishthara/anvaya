import type { CircleId } from '@anvaya/shared'
import { Fragment, useState } from 'react'
import type { ReactNode } from 'react'
import { useCare, useCircleSettings, useHiddenStories } from '../../../web/src/flows'
import type { CarePage, CarePerson } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said } from '../copy'
import { CircleSettingsPart } from '../parts/circle-settings'
import { Face } from '../parts/face'
import { HiddenStories } from '../parts/hidden-stories'
import { NotNow, Page } from '../parts/page'
import { Sure } from '../parts/sure'
import { Link } from '../router'

type Flow = ReturnType<typeof useCare>[1]
interface Props {
  page: CarePage
  flow: Flow
}

/** "Look after this circle": who is in it, who runs it, and leaving it. */
export function CareScreen({ circleId }: { circleId: CircleId }) {
  const copy = useWords()
  const [state, flow] = useCare(circleId)
  const [settings, settingsFlow] = useCircleSettings(circleId)
  const [hidden, hiddenFlow] = useHiddenStories(circleId)
  if (state.show === 'left') {
    return (
      <Page title={copy.care.leave.left({ circle: state.name })}>
        <Link to="/" className="big end" data-step="care.left">
          {copy.sent.done}
        </Link>
      </Page>
    )
  }
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { circle, runsIt } = state.data
  // All at once, or "Leave this circle" would come to lie where something else was.
  if (runsIt && [settings, hidden].some(({ show }) => show === 'loading'))
    return <NotNow show="loading" again={() => void Promise.all([settingsFlow.open(), hiddenFlow.open()])} />
  const people = runsIt && <People key="people" page={state.data} flow={flow} />
  const others = runsIt && (
    <Fragment key="others">
      <CircleSettingsPart state={settings} flow={settingsFlow} />
      <HiddenStories circle={circle} state={hidden} flow={hiddenFlow} />
    </Fragment>
  )
  return (
    <Page title={copy.care.title} back={`/circles/${circleId}`} bar>
      <p className="soft">{circle.name}</p>
      <InOrder ranIt={runsIt} {...{ people, others }} leave={<Leave key="leave" page={state.data} flow={flow} />}>
        {runsIt && <DeleteIt key="delete" circleId={circleId} />}
      </InOrder>
    </Page>
  )
}

interface InOrderProps {
  ranIt: boolean
  people: ReactNode
  others: ReactNode
  leave: ReactNode
  children: ReactNode
}
/** Leaving comes last. For whoever was asked to run it while they were here, it stays where it was. */
function InOrder({ ranIt, people, others, leave, children }: InOrderProps) {
  const [ranItAtFirst] = useState(ranIt)
  return ranItAtFirst ? [people, others, leave, children] : [leave, people, others, children]
}

function People({ page, flow }: Props) {
  const { care, circle: words } = useWords()
  return (
    <section className="col">
      <h2>{care.people}</h2>
      <ul className="col roomy">
        {page.people.map((one) => {
          const { id, name, callName, role, joined, pictureId } = one.member
          return (
            <li key={id} className="card outlined" data-step="care.person">
              <div className="row">
                <Face
                  who={joined ? { id, callName } : undefined}
                  name={callName ?? name}
                  picture={pictureId}
                  size="small-face"
                />
                <span className="grow">
                  <b>{callName ?? name}</b>
                  {one.isMe && <span className="soft"> · {words.you}</span>}
                  {role === 'core' && <span className="soft"> · {care.runs}</span>}
                  {!joined && <span className="soft"> · {care.notJoined}</span>}
                </span>
              </div>
              <With one={one} page={page} flow={flow} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** What can be done with one person. Each asks once more. */
function With({ one, page: { circle, doing, isResting }, flow }: Props & { one: CarePerson }) {
  const [{ words: copy, langs }] = useLanguage()
  const { care } = copy
  const { id, name: own, callName } = one.member
  const name = callName ?? own
  const isWorking = doing.is === 'working'
  const { letRun, stopRunning, takeOut } = care
  return (
    <>
      {one.may.includes('let_run') && (
        <Sure
          {...{ open: letRun.open({ name }), title: letRun.title({ name }), text: letRun.text({ name }) }}
          {...{ yes: letRun.yes({ name }), no: letRun.no, lang: undefined, isWorking, isResting }}
          act={() => void flow.letRun(id)}
          steps={{ open: 'care.let-run', yes: 'care.yes-let-run' }}
        />
      )}
      {one.may.includes('stop_running') && (
        <Sure
          {...{ open: stopRunning.open({ name }), title: stopRunning.title({ name }) }}
          {...{ text: stopRunning.text({ name }), yes: stopRunning.yes, no: stopRunning.no }}
          {...{ lang: undefined, isWorking, isResting }}
          act={() => void flow.stopRunning(id)}
          steps={{ open: 'care.stop-running', yes: 'care.yes-stop-running' }}
        />
      )}
      {one.may.includes('take_out') && (
        <Sure
          {...{ open: takeOut.open({ name }), title: takeOut.title({ name, circle: circle.name }) }}
          {...{ text: takeOut.text({ name }), yes: takeOut.yes({ name }), no: takeOut.no({ name }) }}
          {...{ lang: undefined, isWorking, isResting }}
          more={one.ourChildren.map((child) => (
            <p key={child} lang={langs.care.takeOut.ourChild}>
              {takeOut.ourChild({ name, child })}
            </p>
          ))}
          act={() => void flow.takeOut(id)}
          steps={{ open: 'care.take-out', yes: 'care.yes-take-out' }}
        />
      )}
      {doing.is !== 'nothing' && doing.personId === id && <WhatCame doing={doing} care={care} />}
    </>
  )
}

function WhatCame({ doing, care }: { doing: Exclude<CarePage['doing'], { is: 'nothing' }>; care: Said['care'] }) {
  if (doing.is === 'refused') return <p role="alert">{care.trouble[doing.why]}</p>
  return (
    <p role="status" data-step={doing.is === 'done' ? 'care.done' : undefined}>
      {care[doing.is]}
    </p>
  )
}

function Leave({ page: { circle, runsIt, isOnlyOne, hasChild, doing }, flow }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  const [isLast] = useState(runsIt)
  const { leave, trouble } = copy.care
  // Whoever was taken out isn't in the list any more, so what came of it stands here.
  const isAboutLeaving = doing.is !== 'nothing' && doing.what === 'leave'
  const hasGone =
    doing.is === 'done' && doing.what === 'takeOut' && !circle.members.some(({ id }) => id === doing.personId)
  return (
    <section className={isLast ? 'col end' : 'col'}>
      {(isAboutLeaving || hasGone) && <WhatCame doing={doing} care={copy.care} />}
      {isOnlyOne ? (
        <p className="soft" data-step="care.only-one">
          {trouble.nobody_else_runs}
        </p>
      ) : (
        <Sure
          {...{ open: leave.open, title: leave.title({ circle: circle.name }), text: leave.text }}
          {...{ yes: leave.yes, no: leave.no, lang: undefined, isWorking: doing.is === 'working' }}
          more={
            <>
              <p lang={langs.care.leave.child}>{leave.child}</p>
              {hasChild && <p lang={langs.care.leave.shelf}>{leave.shelf}</p>}
            </>
          }
          act={() => void flow.leave()}
          steps={{ open: 'care.leave', yes: 'care.yes-leave' }}
        />
      )}
    </section>
  )
}

/** Only for whoever runs it. The next page asks, and says before what goes. */
function DeleteIt({ circleId }: { circleId: CircleId }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <Link to={`/circles/${circleId}/delete`} className="plain" lang={langs.deleteCircle.open} data-step="circle.delete">
      {copy.deleteCircle.open}
    </Link>
  )
}
