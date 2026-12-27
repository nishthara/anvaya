import type { CircleId } from '@anvaya/shared'
import { useState } from 'react'
import { useInvite } from '../../../web/src/flows'
import type { InviteState, NotJoined } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Field } from '../parts/fields'
import { NewcomerForm } from '../parts/newcomer'
import { NotNow, Page } from '../parts/page'
import { ShareLink } from '../parts/share-link'
import { SignInForm } from '../parts/sign-in-form'
import { Sure } from '../parts/sure'
import { NO_TAG, TagFields, tagFrom } from '../parts/tag'
import { Link } from '../router'

type Flow = ReturnType<typeof useInvite>[1]

export function InviteScreen({ circleId }: { circleId: CircleId }) {
  const copy = useWords()
  const [state, flow] = useInvite(circleId)
  if (state.show === 'form') return <Whom state={state} flow={flow} />
  if (state.show !== 'invited') return <NotNow show={state.show} again={() => void flow.open()} />
  const { name, linkUrl, takingBack } = state
  return (
    <Page title={linkUrl === null ? name : copy.invite.done.title({ name })}>
      {linkUrl === null ? (
        <Emailed state={state} flow={flow} />
      ) : (
        <ShareLink url={linkUrl} text={copy.invite.shareText({ name })} by="invite" step="invite.link" />
      )}
      <div className="col tight">
        <button className="plain" disabled={takingBack === 'working'} onClick={flow.another} data-step="invite.another">
          {copy.invite.another}
        </button>
        <Link to="/" className="plain" data-step="go.home">
          {copy.sent.done}
        </Link>
      </div>
    </Page>
  )
}

interface EmailedProps {
  state: Extract<InviteState, { show: 'invited' }>
  flow: Flow
}

function Emailed({ state, flow }: EmailedProps) {
  const copy = useWords()
  const { email, takingBack } = state
  return (
    <>
      <div role="status" className="col tight">
        {takingBack === 'done' && <p data-step="invite.taken-back">{copy.invite.takeBack.done}</p>}
        {takingBack !== 'done' && takingBack !== 'not_found' && <p data-step="invite.emailed">{copy.invite.emailed}</p>}
        <b className="address" data-step="invite.address">
          {email}
        </b>
      </div>
      {takingBack === 'no' && <p>{copy.invite.wrongEmail}</p>}
      {takingBack !== 'done' && <TakeBack state={state} flow={flow} />}
    </>
  )
}

function TakeBack({ state: { circle, takingBack }, flow }: EmailedProps) {
  const copy = useWords()
  const { title, text, yes, no, trouble } = copy.invite.takeBack
  const take = () => void flow.takeBack()
  const why = takingBack === 'no' || takingBack === 'working' || takingBack === 'done' ? null : takingBack
  return (
    <>
      {why && (
        <p role="alert" data-step="invite.not-taken-back">
          {trouble[why]}
        </p>
      )}
      {why === 'not_found' && (
        <Link to={`/circles/${circle.id}/care`} className="big quiet" data-step="invite.look-after">
          {copy.care.title}
        </Link>
      )}
      {why === 'signed_out' && <SignInForm done={take} />}
      {why !== 'not_found' && why !== 'signed_out' && (
        <Sure
          {...{ open: copy.care.invited.takeBack, title, text, yes, no }}
          {...{ lang: undefined, isWorking: takingBack === 'working', act: take }}
          steps={{ open: 'invite.take-back', yes: 'invite.yes-take-back' }}
        />
      )}
    </>
  )
}

interface WhomProps {
  state: Extract<InviteState, { show: 'form' }>
  flow: Flow
}

function Whom({ state, flow }: WhomProps) {
  const copy = useWords()
  const { circle, notJoined, byEmail, sending } = state
  const [chosen, setChosen] = useState<NotJoined | null>(null)
  return (
    <Page title={copy.invite.title} back={`/circles/${circle.id}`}>
      <p className="soft">{copy.invite.into({ circle: circle.name })}</p>
      {notJoined.length > 0 && (
        <section className="col">
          <h2>{copy.invite.here}</h2>
          <div className="chips">
            {notJoined.map((one) => (
              <button
                key={one.personId}
                className="chip"
                disabled={sending}
                {...(byEmail && { 'aria-pressed': chosen?.personId === one.personId })}
                onClick={() => {
                  if (!byEmail) return void flow.inviteToTheirPlace(one)
                  flow.another()
                  setChosen(chosen?.personId === one.personId ? null : one)
                }}
                data-step="invite.their-place"
              >
                {copy.invite.theirPlace({ name: one.name })}
              </button>
            ))}
          </div>
          {!chosen && <h2>{copy.invite.somebodyNew}</h2>}
        </section>
      )}
      {chosen && <ToTheirPlace key={chosen.personId} state={state} flow={flow} who={chosen} />}
      {/* It stays, or what was typed there would be gone after a tap on somebody else. */}
      <div className={chosen ? '' : 'in-place'} hidden={chosen !== null}>
        <SomebodyNew state={chosen ? { ...state, trouble: null } : state} flow={flow} />
      </div>
    </Page>
  )
}

function SomebodyNew({ state: { circle, byEmail, sending, trouble }, flow }: WhomProps) {
  const [{ words: copy, langs }] = useLanguage()
  const [typed, setTyped] = useState(NO_TAG)
  const [email, setEmail] = useState('')
  const tag = tagFrom(typed)
  return (
    <NewcomerForm
      trouble={trouble}
      sending={sending}
      words={copy.invite}
      steps={{ name: 'invite.name', go: 'invite.go' }}
      send={(who) => void flow.invite(who, tag, email)}
    >
      {byEmail && <TheirEmail value={email} change={setEmail} />}
      <TagFields tag={typed} change={setTyped} label={copy.tag.theirs} others={circle.members} />
      {tag && (
        <p className="small soft" lang={langs.tag.theySay}>
          {copy.tag.theySay}
        </p>
      )}
    </NewcomerForm>
  )
}

/** Their name is there already, so only the email is asked for. */
function ToTheirPlace({ state: { sending, trouble }, flow, who }: WhomProps & { who: NotJoined }) {
  const copy = useWords()
  const [email, setEmail] = useState('')
  const go = () => void flow.inviteToTheirPlace(who, undefined, email)
  return (
    <>
      <form
        className="col roomy grow"
        onSubmit={(event) => {
          event.preventDefault()
          go()
        }}
      >
        <TheirEmail value={email} change={setEmail} />
        <p role="alert">{trouble && copy.newcomer.trouble[trouble]}</p>
        {trouble !== 'signed_out' && (
          <button className="big end" type="submit" disabled={sending} data-step="invite.go">
            {sending ? copy.invite.going : copy.invite.go}
          </button>
        )}
      </form>
      {trouble === 'signed_out' && <SignInForm done={go} />}
    </>
  )
}

function TheirEmail({ value, change }: { value: string; change: (value: string) => void }) {
  const copy = useWords()
  return (
    <Field
      label={copy.invite.email}
      hint={copy.invite.emailHint}
      type="email"
      autoComplete="off"
      value={value}
      change={change}
      step="invite.email"
    />
  )
}
