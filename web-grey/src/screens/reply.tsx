import type { CircleId, HasReplies } from '@anvaya/shared'
import { useEffect, useState } from 'react'
import { isReadyToReply, useReplying } from '../../../web/src/flows'
import type { ReplyingState, ReplyingTrouble } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { AsForAPost } from '../copy/replies'
import { GoesAlong, InYourMessage } from '../parts/in-message'
import type { Way } from '../parts/in-message'
import { NotNow, Page } from '../parts/page'
import { Picker } from '../parts/picker'
import { thingAddress } from '../parts/replies'
import { useLeftWhileSending } from '../parts/sending'
import { SignInForm } from '../parts/sign-in-form'
import { Talk } from '../parts/talk'
import { goTo, Link } from '../router'

type Flow = ReturnType<typeof useReplying>[1]
type Writing = Extract<ReplyingState, { show: 'writing' }>
interface Props {
  to: HasReplies
  /** The first is where it goes. The others are where the page they come from showed it. */
  circleIds: [CircleId, ...CircleId[]]
  from: string | null
}

export function ReplyScreen({ to, circleIds, from }: Props) {
  const [state, flow] = useReplying(to, circleIds[0])
  const back = thingAddress(to, { circleIds, from })
  const isSent = state.show === 'sent'
  useLeftWhileSending(state.show === 'writing' && state.sending, back)
  useEffect(() => {
    if (isSent) goTo(`${back}&added`, { instead: true })
  }, [isSent, back])
  if (state.show === 'writing') return <Write state={state} flow={flow} back={back} />
  if (state.show === 'sent') return null
  return <NotNow show={state.show} again={() => void flow.open()} />
}

const WAYS = ['say', 'write', 'picture', 'page'] as const

function Write({ state, flow, back }: { state: Writing; flow: Flow; back: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const { page } = copy.replies
  const [way, setWay] = useState<Way>('say')
  return (
    <Page title={page.title} back={back}>
      <p lang={langs.replies.page.who} data-step="reply.who">
        {page.who({ circle: state.circle.name })}
      </p>
      <InYourMessage
        title={page.message}
        has={state}
        flow={flow}
        ways={WAYS}
        way={way}
        choose={(one) => {
          void flow.stop()
          setWay(one)
        }}
        isSending={state.sending}
        part="reply"
      />
      <Panel way={way} state={state} flow={flow} />
      <Send state={state} flow={flow} back={back} />
    </Page>
  )
}

function Panel({ way, state, flow }: { way: Way; state: Writing; flow: Flow }) {
  const copy = useWords()
  if (way === 'say') return <Talk {...state} part="reply" idle={copy.replies.page.idle} flow={flow} asksFirst />
  if (way === 'write') return <Words state={state} flow={flow} label={copy.post.words} below={copy.post.anyLanguage} />
  const files = state.files.filter(({ kind }) => (kind === 'page') === (way === 'page'))
  return (
    <>
      <Picker kind={way} files={files} add={flow.add} remove={flow.remove} part="reply" />
      {way === 'picture' && files.length > 0 && <Words state={state} flow={flow} label={copy.post.caption} />}
    </>
  )
}

interface WordsProps {
  state: Writing
  flow: Flow
  label: string
  below?: string
}
function Words({ state, flow, label, below }: WordsProps) {
  return (
    <label className="col tight">
      <span className="small soft">{label}</span>
      <textarea
        className="field"
        value={state.words}
        readOnly={state.sending}
        onChange={({ target }) => {
          flow.write(target.value)
        }}
        data-step="reply.words"
      />
      {below !== undefined && <span className="small soft">{below}</span>}
    </label>
  )
}

const isAsForAPost = (why: ReplyingTrouble): why is AsForAPost =>
  why === 'file_refused' || why === 'file_too_big' || why === 'too_long'

function TroubleNote({ why }: { why: ReplyingTrouble | null }) {
  const [{ words: copy, langs }] = useLanguage()
  if (why === 'taken_out') {
    return (
      <p role="alert" lang={langs.takenDown.refused}>
        {copy.takenDown.refused}
      </p>
    )
  }
  if (why !== null && isAsForAPost(why)) return <p role="alert">{copy.post.trouble[why]}</p>
  return <p role="alert">{why && copy.replies.page.trouble[why]}</p>
}

function Send({ state, flow, back }: { state: Writing; flow: Flow; back: string }) {
  const [{ words: copy, langs }] = useLanguage()
  const { page } = copy.replies
  const { trouble, sending } = state
  return (
    <div className="col end">
      <TroubleNote why={trouble} />
      {trouble === 'signed_out' && <SignInForm done={() => void flow.signedIn()} />}
      {trouble === 'already_sent' && (
        <Link to={back} className="big" data-step="reply.see">
          {page.see}
        </Link>
      )}
      {trouble === 'check_needed' && (
        <>
          <p className="small soft" lang={langs.ask.checkFirst}>
            {copy.ask.checkFirst}
          </p>
          <button
            className="big"
            lang={langs.ask.agree}
            disabled={sending}
            onClick={() => void flow.agree()}
            data-step="reply.agree"
          >
            {copy.ask.agree}
          </button>
        </>
      )}
      {trouble !== 'check_needed' && trouble !== 'already_sent' && (
        <>
          <GoesAlong has={state} isForMe={false} part="reply" />
          <button
            className="big"
            disabled={sending || !isReadyToReply(state)}
            onClick={() => void flow.send()}
            data-step="reply.send"
          >
            {sending ? page.sending : page.send}
          </button>
        </>
      )}
    </div>
  )
}
