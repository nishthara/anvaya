import type { ThreadId } from '@anvaya/shared'
import { useState } from 'react'
import { isReadyToAdd, nameIn, useSayTo } from '../../../web/src/flows'
import type { SayToState } from '../../../web/src/flows'
import { Link } from '../../../web-grey/src/router'
import { useLanguage, useWords } from '../copy'
import { CheckNote } from '../parts/check-note'
import { Icon } from '../parts/icons'
import { MayAi } from '../parts/may-ai'
import { NotNow, Page } from '../parts/page'
import { SignInForm } from '../parts/sign-in-form'
import { Talk } from '../parts/talk'
import { figureFrom } from '../puppets/who'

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
    <Link to={`/circles/${state.circleId}/invite`} className="press other" data-step="say-to.invite">
      {sayTo.invite({ name })}
    </Link>
  )
}

/** Never that they hear it, while the check keeps it back. */
function useWhatBecameOfIt({ check, hasJoined }: Sent, name: string): { title: string; lang: string | undefined } {
  const [{ words: copy, langs }] = useLanguage()
  if (check && check.status !== 'fine') {
    return { title: copy.post.shared.title.held, lang: langs.post.shared.title.held }
  }
  return {
    title: hasJoined ? copy.sayTo.sent({ name }) : copy.sayTo.kept({ name }),
    lang: langs.sayTo[hasJoined ? 'sent' : 'kept'],
  }
}

function HasSent({ state }: { state: Sent }) {
  const { sayTo } = useWords()
  const name = useTheirName(state)
  const { title, lang } = useWhatBecameOfIt(state, name)
  return (
    <Page title={title} heading={<span lang={lang}>{title}</span>} who={figureFrom(state.members, state.to)}>
      <span data-step="say-to.sent" />
      {state.check && <CheckNote check={state.check} again={() => undefined} />}
      <InviteThem state={state} name={name} />
      <Link to={`/threads/${state.threadId}`} className="press" data-step="say-to.back">
        {sayTo.back}
      </Link>
    </Page>
  )
}

function Writes({ state, flow }: { state: Writing; flow: Flow }) {
  const [{ words: copy, langs }] = useLanguage()
  const { sayTo } = copy
  const { recorder, mayAskAi, aiAllowed, threadId, hasJoined, members, to } = state
  const name = useTheirName(state)
  return (
    <Page
      title={sayTo.open({ name })}
      back={`/threads/${threadId}`}
      who={figureFrom(members, to)}
      scene={
        <p lang={langs.sayTo[hasJoined ? 'only' : 'later']}>
          {hasJoined ? sayTo.only({ name }) : sayTo.later({ name })}
        </p>
      }
    >
      <InviteThem state={state} name={name} />
      <Says state={state} flow={flow} />
      {recorder.is === 'recorded' && mayAskAi && <MayAi allowed={aiAllowed} choose={flow.allowAi} part="say-to" />}
      <Send state={state} flow={flow} name={name} />
    </Page>
  )
}

function Says({ state, flow }: { state: Writing; flow: Flow }) {
  const { sayTo, ask } = useWords()
  // The page may have been covered for a while. What they had written is there again.
  const [isWriting, setIsWriting] = useState(state.words !== '')
  return (
    <>
      {isWriting ? (
        <label className="asked">
          <span>{sayTo.words}</span>
          <textarea
            className="field"
            maxLength={1000}
            value={state.words}
            readOnly={state.sending}
            onChange={({ target }) => {
              flow.write(target.value)
            }}
            data-step="say-to.words"
          />
          {state.recorder.is === 'recorded' && <span className="small soft">{ask.spokenFirst}</span>}
        </label>
      ) : (
        <Talk {...state} part="say-to" idle={sayTo.idle} flow={flow} />
      )}
      <div role="group" aria-label={ask.how} className="choices centred">
        <button
          className="choice"
          aria-pressed={!isWriting}
          onClick={() => {
            setIsWriting(false)
          }}
        >
          <Icon name="microphone" />
          {ask.say}
        </button>
        <button
          className="choice"
          aria-pressed={isWriting}
          onClick={() => {
            void flow.stop()
            setIsWriting(true)
          }}
          data-step="say-to.write"
        >
          <Icon name="pen" />
          {ask.write}
        </button>
      </div>
    </>
  )
}

function Send({ state, flow, name }: { state: Writing; flow: Flow; name: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const { trouble, sending } = state
  return (
    <div className="stack act">
      <p role="alert" lang={trouble ? langs.sayTo.trouble[trouble] : undefined}>
        {trouble && copy.sayTo.trouble[trouble]}
      </p>
      {trouble === 'signed_out' && <SignInForm done={() => void flow.signedIn()} />}
      {trouble === 'check_needed' ? (
        <>
          <p lang={langs.ask.checkFirst}>{copy.ask.checkFirst}</p>
          <button
            className="press"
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
          className="press"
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
