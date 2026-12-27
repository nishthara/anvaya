import type { ThreadId } from '@anvaya/shared'
import { useState } from 'react'
import { isReadyToAdd, nameIn, useSayTo } from '../../../web/src/flows'
import type { SayToState } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { CheckNote } from '../parts/check-note'
import { MayAi } from '../parts/may-ai'
import { NotNow, Page } from '../parts/page'
import { SignInForm } from '../parts/sign-in-form'
import { Talk } from '../parts/talk'
import { Link } from '../router'

type Flow = ReturnType<typeof useSayTo>[1]
type Writing = Extract<SayToState, { show: 'writing' }>
type Sent = Extract<SayToState, { show: 'sent' }>

/** Something about a story that only one person hears. */
export function SayToScreen({ threadId }: { threadId: ThreadId }) {
  const [state, flow] = useSayTo(threadId)
  if (state.show === 'writing') return <Writes state={state} flow={flow} />
  if (state.show === 'sent') return <HasSent state={state} />
  return <NotNow show={state.show} again={() => void flow.open()} />
}

const useTheirName = ({ members, to }: Pick<Writing, 'members' | 'to'>) => {
  const { somebody } = useWords()
  return nameIn(members, to) ?? somebody
}

/** Only for whoever runs the circle, and only while they haven't joined. */
function InviteThem({ state, name }: { state: Writing | Sent; name: string }) {
  const { sayTo } = useWords()
  if (!state.mayInvite) return null
  return (
    <Link to={`/circles/${state.circleId}/invite`} className="big quiet" data-step="say-to.invite">
      {sayTo.invite({ name })}
    </Link>
  )
}

function HasSent({ state }: { state: Sent }) {
  const [{ words, langs }] = useLanguage()
  const { sayTo } = words
  const name = useTheirName(state)
  // Never that they hear it while nobody can.
  const isHeld = state.check !== null && state.check.status !== 'fine'
  const title = isHeld ? words.post.shared.title.held : state.hasJoined ? sayTo.sent({ name }) : sayTo.kept({ name })
  const lang = isHeld ? langs.post.shared.title.held : langs.sayTo[state.hasJoined ? 'sent' : 'kept']
  return (
    <Page title={title} heading={<span lang={lang}>{title}</span>}>
      <span data-step="say-to.sent" />
      {state.check && <CheckNote check={state.check} again={() => undefined} />}
      <InviteThem state={state} name={name} />
      <Link to={`/threads/${state.threadId}`} className="big end" data-step="say-to.back">
        {sayTo.back}
      </Link>
    </Page>
  )
}

function Writes({ state, flow }: { state: Writing; flow: Flow }) {
  const [{ words: copy, langs }] = useLanguage()
  const { sayTo, ask } = copy
  const [isWriting, setIsWriting] = useState(false)
  const { recorder, words, mayAskAi, aiAllowed, threadId, hasJoined } = state
  const name = useTheirName(state)
  return (
    <Page title={sayTo.open({ name })} back={`/threads/${threadId}`}>
      <p className="soft" lang={langs.sayTo[hasJoined ? 'only' : 'later']}>
        {hasJoined ? sayTo.only({ name }) : sayTo.later({ name })}
      </p>
      <InviteThem state={state} name={name} />
      {isWriting ? (
        <label className="col tight">
          <span className="small soft">{sayTo.words}</span>
          <textarea
            className="field"
            maxLength={1000}
            value={words}
            readOnly={state.sending}
            onChange={({ target }) => {
              flow.write(target.value)
            }}
            data-step="say-to.words"
          />
          {recorder.is === 'recorded' && <span className="small soft">{ask.spokenFirst}</span>}
        </label>
      ) : (
        <>
          <Talk {...state} part="say-to" idle={sayTo.idle} flow={flow} />
          <button
            className="plain"
            onClick={() => {
              void flow.stop()
              setIsWriting(true)
            }}
            data-step="say-to.write"
          >
            {sayTo.write}
          </button>
        </>
      )}
      {recorder.is === 'recorded' && mayAskAi && <MayAi allowed={aiAllowed} choose={flow.allowAi} part="say-to" />}
      <Send state={state} flow={flow} name={name} />
    </Page>
  )
}

function Send({ state, flow, name }: { state: Writing; flow: Flow; name: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const { trouble, sending } = state
  return (
    <div className="col end">
      <p role="alert" lang={trouble ? langs.sayTo.trouble[trouble] : undefined}>
        {trouble && copy.sayTo.trouble[trouble]}
      </p>
      {trouble === 'signed_out' && <SignInForm done={() => void flow.signedIn()} />}
      {trouble === 'check_needed' ? (
        <>
          <p className="small soft" lang={langs.ask.checkFirst}>
            {copy.ask.checkFirst}
          </p>
          <button
            className="big"
            lang={langs.ask.agree}
            disabled={sending}
            onClick={() => void flow.agree()}
            data-step="say-to.agree"
          >
            {copy.ask.agree}
          </button>
        </>
      ) : (
        <button
          className="big"
          disabled={sending || !isReadyToAdd(state)}
          onClick={() => void flow.send()}
          data-step="say-to.send"
        >
          {sending ? copy.sayTo.sending : copy.sayTo.send({ name })}
        </button>
      )}
    </div>
  )
}
