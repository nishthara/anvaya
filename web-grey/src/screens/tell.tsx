import type { Thread, ThreadId } from '@anvaya/shared'
import { useRef, useState } from 'react'
import type { RefObject } from 'react'
import { isReadyToAdd, nameIn, showsAndReads, useTell } from '../../../web/src/flows'
import type { TellState } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said } from '../copy'
import { CheckNote } from '../parts/check-note'
import { SeenFiles } from '../parts/files'
import { Icon } from '../parts/icons'
import { MayAi } from '../parts/may-ai'
import { KeptHere } from '../parts/my-recording'
import { NotNow, Page } from '../parts/page'
import { SignInForm } from '../parts/sign-in-form'
import { PlayButton, SoundTrouble } from '../parts/sound'
import { Talk } from '../parts/talk'
import { Original } from '../parts/their-words'
import { AboutAi, WhichGoes } from '../parts/which-goes'
import { Link } from '../router'
import { GatheringScreen } from './gathering'

type Flow = ReturnType<typeof useTell>[1]
type Telling = Extract<TellState, { show: 'question' }>
type Sent = Extract<TellState, { show: 'sent' }>

const whoAsked = ({ members, thread }: Telling | Sent, copy: Said) => nameIn(members, thread.askedBy) ?? copy.somebody

/** For somebody who was asked, and has an account. */
export function TellScreen({ threadId }: { threadId: ThreadId }) {
  const [state, flow] = useTell(threadId)
  if (state.show === 'question') return <Tell state={state} flow={flow} />
  if (state.show === 'sent') return <Thanks state={state} />
  if (state.show === 'closed') return <KeptHere state={state} flow={flow} />
  if (state.show === 'nothing_to_tell') return <GatheringScreen threadId={threadId} />
  return <NotNow show={state.show} again={() => void flow.open()} />
}

function Tell({ state, flow }: { state: Telling; flow: Flow }) {
  const [{ words: copy, langs }] = useLanguage()
  const { recorder, words } = state
  const isSpoken = recorder.is === 'recorded'
  const [isWriting, setIsWriting] = useState(!isSpoken && words !== '')
  const from = whoAsked(state, copy)
  const question = useRef<HTMLParagraphElement>(null)
  // Until it is recorded, nobody knows which of the two will go.
  const isTalking = recorder.is === 'asking' || recorder.is === 'recording'
  const showIt = () => {
    showsAndReads(flow.showTheirWords, question)
  }
  return (
    <Page title={copy.answer.asks({ from })} back="/" className="for-elders">
      <TheQuestion state={state} flow={flow} words={question} />
      <SayOrWrite
        isWriting={isWriting}
        choose={(writes) => {
          if (writes) void flow.stop()
          setIsWriting(writes)
        }}
      />
      {isWriting ? (
        <TheirWords state={state} write={flow.write} />
      ) : (
        <Talk {...state} part="answer" idle={copy.answer.idle} flow={flow} />
      )}
      {!isTalking && (isSpoken || isWriting || words.trim() !== '') && (
        <WhatGoes
          {...{ state, flow, isWriting, from }}
          sendWords={() => {
            void flow.recordAgain()
            setIsWriting(true)
          }}
        />
      )}
      <div role="status">
        {state.late && (
          <button className="big quiet" lang={langs.theirWords.hasCome} onClick={showIt} data-step="theirs.show">
            {copy.theirWords.hasCome}
          </button>
        )}
      </div>
    </Page>
  )
}

function SayOrWrite({ isWriting, choose }: { isWriting: boolean; choose: (writes: boolean) => void }) {
  const { ask } = useWords()
  return (
    <div role="group" aria-label={ask.how} className="ways">
      {[false, true].map((writes) => (
        <button
          key={String(writes)}
          aria-pressed={isWriting === writes}
          onClick={() => {
            choose(writes)
          }}
          data-step={writes ? 'answer.write' : 'answer.say'}
        >
          <Icon name={writes ? 'pen' : 'microphone'} />
          {writes ? ask.write : ask.say}
        </button>
      ))}
    </div>
  )
}

function TheirWords({ state, write }: { state: Telling; write: Flow['write'] }) {
  const { tell } = useWords()
  return (
    <label className="col tight">
      <span className="small soft">{tell.words}</span>
      <textarea
        className="field"
        maxLength={1000}
        value={state.words}
        readOnly={state.sending}
        onChange={({ target }) => {
          write(target.value)
        }}
        data-step="answer.words"
      />
    </label>
  )
}

interface GoesProps {
  state: Telling
  flow: Flow
  isWriting: boolean
  from: string
  /** What they typed is to go, so the recording is thrown away. */
  sendWords: () => void
}
/** Which of the two it is, what they said about AI, and the button. */
function WhatGoes({ state, flow, isWriting, from, sendWords }: GoesProps) {
  const [{ words: copy, langs }] = useLanguage()
  const { recorder, words, aiAllowed, mayAskAi, sending, trouble } = state
  const isSpoken = recorder.is === 'recorded'
  return (
    <>
      <WhichGoes {...{ isSpoken, words, isWriting, sending, sendWords }} />
      {isSpoken && mayAskAi && <MayAi allowed={aiAllowed} choose={flow.allowAi} />}
      {!(isSpoken && mayAskAi) && <AboutAi isKnown={!mayAskAi} />}
      <Trouble trouble={trouble} sending={sending} flow={flow} threadId={state.thread.id} />
      {trouble !== 'check_needed' && (
        <div className="col tight">
          {isSpoken && aiAllowed === null && (
            <p className="small soft" lang={langs.answer.chooseFirst}>
              {copy.answer.chooseFirst}
            </p>
          )}
          <button
            className="big"
            disabled={sending || !isReadyToAdd(state)}
            onClick={() => void flow.send()}
            data-step="answer.send"
          >
            {sending ? copy.ask.sending : copy.answer.send({ name: from })}
          </button>
        </div>
      )}
    </>
  )
}

interface QuestionProps {
  state: Telling
  flow: Flow
  words: RefObject<HTMLParagraphElement | null>
}
function TheQuestion({ state, flow, words: here }: QuestionProps) {
  const copy = useWords()
  const { hasAudio, text, readAloud, forChild } = state.question
  const words = readAloud?.text ?? text
  return (
    <div className="card" data-step="answer.question">
      <div className="row">
        {(hasAudio || readAloud) && <Hear isOriginal={hasAudio} state={state} flow={flow} />}
        <p ref={here} tabIndex={-1} className={`grow to-tap ${words ? 'quote' : ''}`}>
          {words ?? copy.listen.spoken}
        </p>
      </div>
      {forChild && <p className="small soft">{copy.forChild({ name: forChild.name })}</p>}
      {readAloud && <ByAi hasOriginal={hasAudio} flow={flow} />}
      <Original turn={state.question} />
      <SeenFiles turn={state.question} />
      <SoundTrouble sound={state.sound} what={hasAudio ? 'question' : 'read_aloud'} />
    </div>
  )
}

function Hear({ isOriginal, state: { sound }, flow }: { isOriginal: boolean; state: Telling; flow: Flow }) {
  const copy = useWords()
  return (
    <PlayButton
      sound={sound}
      what={isOriginal ? 'question' : 'read_aloud'}
      label={isOriginal ? copy.listen.hearQuestion : copy.answer.readAloud}
      play={() => void flow.playQuestion()}
      stop={flow.quiet}
    />
  )
}

function ByAi({ hasOriginal, flow }: { hasOriginal: boolean; flow: Flow }) {
  const copy = useWords()
  return (
    <>
      <p className="small soft" data-step="theirs.by-ai">
        {copy.answer.byAi}
      </p>
      {hasOriginal && (
        <button className="plain" onClick={() => void flow.playReadAloud()}>
          {copy.answer.readAloud}
        </button>
      )}
    </>
  )
}

interface TroubleProps extends Pick<Telling, 'trouble' | 'sending'> {
  flow: Flow
  threadId: ThreadId
}
function Trouble({ trouble, sending, flow, threadId }: TroubleProps) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <>
      <p role="alert" lang={trouble ? langs.tell.trouble[trouble] : undefined}>
        {trouble && copy.tell.trouble[trouble]}
      </p>
      {trouble === 'signed_out' && <SignInForm done={() => void flow.signedIn()} />}
      {trouble === 'already_sent' && (
        <Link to={`/threads/${threadId}`} className="big quiet" data-step="answer.see-sent">
          {copy.tell.see}
        </Link>
      )}
      {trouble === 'check_needed' && (
        <>
          <p className="small soft" lang={langs.ask.checkFirst}>
            {copy.ask.checkFirst}
          </p>
          <button className="big" lang={langs.ask.agree} disabled={sending} onClick={() => void flow.agree()}>
            {copy.ask.agree}
          </button>
        </>
      )}
    </>
  )
}

const isForChild = ({ turns }: Thread) => turns.some(({ kind, forChild }) => kind === 'question' && forChild)

function Thanks({ state }: { state: Sent }) {
  const copy = useWords()
  const { check, thread } = state
  return (
    <Page title={copy.answer.thanks.title} className="for-elders">
      <p data-step="answer.thanks">
        {check && check.status !== 'fine'
          ? copy.tell.thanks.closed
          : copy.tell.thanks[state.isTyped ? 'typed' : 'open']({ name: whoAsked(state, copy) })}
      </p>
      <CheckNote check={check} about="story" forChild={isForChild(thread)} />
      <div className="col end">
        <Link to={`/threads/${thread.id}`} className="big">
          {copy.tell.see}
        </Link>
        <Link to="/" className="plain" data-step="go.home">
          {copy.sent.done}
        </Link>
      </div>
    </Page>
  )
}
