import type { Member, PersonId } from '@anvaya/shared'
import { useState } from 'react'
import { isPost, isReadyToPost, isWithAi, nameIn, nobodyIn, usePosting } from '../../../web/src/flows'
import type { PostingState } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said } from '../copy'
import { Icon } from '../parts/icons'
import { NotYet } from '../parts/not-yet'
import { NotNow, Page } from '../parts/page'
import { Picker, WholePages } from '../parts/picker'
import { ReadForMe } from '../parts/read-for-me'
import { ForWhom, When } from '../parts/for-whom'
import { SeeSent, StillSending, useLeftWhileSending } from '../parts/sending'
import { SignInForm } from '../parts/sign-in-form'
import { Talk } from '../parts/talk'
import { ToWhom } from '../parts/to-whom'
import { AddDate } from '../parts/when-happened'
import { WhichChild } from '../parts/which-child'
import { SharedScreen } from './shared'

export type PostingFlow = ReturnType<typeof usePosting>[1]
export type Writing = Extract<PostingState, { show: 'writing' }>
interface Props {
  state: Writing
  flow: PostingFlow
}

interface From {
  circleId: string | undefined
  childId: string | undefined
  personId: string | undefined
  onlyMe: boolean
}

export function PostScreen({ circleId, childId, personId, onlyMe }: From) {
  const [state, flow] = usePosting({ circleId, childId, personId, onlyMe })
  const back = backTo({ circleId, childId, onlyMe })
  const isWriting = state.show === 'writing'
  useLeftWhileSending(isWriting && state.sending, isWriting ? whereItGoes(state) : '/')
  if (state.show === 'writing') return <Write state={state} flow={flow} back={back} first={onlyMe ? 'write' : 'say'} />
  if (state.show === 'shared') return <SharedScreen state={state} flow={flow} back={back} />
  return <NotNow show={state.show} again={() => void flow.open()} />
}

/** Where they find it: also a letter to one person stands in the circle it was sent in. */
const whereItGoes = ({ onlyMe, chosen: [first] }: Pick<Writing, 'onlyMe' | 'chosen'>) =>
  onlyMe ? '/just-me' : first === undefined ? '/' : `/circles/${first}`

function backTo({ circleId, childId, onlyMe }: Omit<From, 'personId'>): string {
  if (onlyMe) return '/just-me'
  if (childId !== undefined) return `/children/${childId}`
  return circleId === undefined ? '/' : `/circles/${circleId}`
}

const WAYS = ['say', 'write', 'picture', 'page'] as const
type Way = (typeof WAYS)[number]
const ICONS = { say: 'microphone', write: 'pen', picture: 'picture', page: 'page' } as const

/** `first`: a few lines at night begin with writing. */
function Write({ state, flow, back, first }: Props & { back: string; first: Way }) {
  const [{ words: copy, langs }] = useLanguage()
  const [way, setWay] = useState<Way>(first)
  const { title, lang } = state.onlyMe
    ? { title: copy.post.onlyMe.open, lang: langs.post.onlyMe.open }
    : { title: copy.post.title, lang: undefined }
  return (
    <Page title={title} heading={<span lang={lang}>{title}</span>} back={back}>
      <div role="group" aria-label={copy.post.how} className="ways four">
        {WAYS.map((one) => (
          <button
            key={one}
            aria-pressed={way === one}
            onClick={() => {
              void flow.stop()
              setWay(one)
            }}
            data-step={`post.way-${one}`}
          >
            <Icon name={ICONS[one]} />
            {copy.post.ways[one]}
            {isInIt(one, state) && (
              <i className="dot">
                <span className="unseen">{copy.post.inIt}</span>
              </i>
            )}
          </button>
        ))}
      </div>
      <Panel way={way} state={state} flow={flow} />
      {/* What goes is what they pressed "send" for, so nothing here can be tapped while it does. */}
      <fieldset disabled={state.sending}>
        <ForWhom state={state} flow={flow} />
        <ToWhom state={state} flow={flow} />
        <WhichChild {...state} isForAll={!state.onlyMe} choose={flow.chooseChild} step="post.child" />
        {!state.onlyMe && <When state={state} choose={flow.when} />}
        {isPost(state) && <AddDate was={state.happened} change={flow.happenedIn} />}
      </fieldset>
      <Send state={state} flow={flow} />
    </Page>
  )
}

const isOn = (way: Way, { kind }: Writing['files'][number]) => way === (kind === 'page' ? 'page' : 'picture')

function isInIt(way: Way, { recorder, words, files }: Writing): boolean {
  if (way === 'say') return recorder.is === 'recorded'
  if (way === 'write') return words.trim() !== ''
  return files.some((one) => isOn(way, one))
}

/** AI writes down what they say, and types out a page where the server offers that. */
const canBeRead = (way: Way, { typesOutPages }: Writing): way is 'say' | 'page' =>
  way === 'say' || (way === 'page' && typesOutPages)

function Panel({ way, state, flow }: Props & { way: Way }) {
  const copy = useWords()
  const [shapes, setShapes] = useState<Record<string, number>>({})
  if (way === 'write') return <Words way={way} state={state} flow={flow} />
  const files = state.files.filter((one) => isOn(way, one))
  // What AI makes of it has to stand beside where it comes from. The field and the paper are there from when they ask for
  // it, so nothing below moves when the words come.
  const hasWords = way === 'picture' ? files.length > 0 : isWithAi(state)
  return (
    <>
      {way === 'say' ? (
        <Talk {...state} part="post" idle={copy.post.idle} flow={flow} />
      ) : (
        <Picker
          kind={way}
          files={files}
          add={flow.add}
          remove={flow.remove}
          hasShape={(key, shape) => {
            setShapes((all) => ({ ...all, [key]: shape }))
          }}
        />
      )}
      {canBeRead(way, state) && isInIt(way, state) && <ReadForMe reading={state.reading} way={way} flow={flow} />}
      {hasWords && way === 'page' && <WholePages files={files} shapes={shapes} />}
      {hasWords && <Words way={way} state={state} flow={flow} />}
    </>
  )
}

function Words({ way, state: { words, sending, reading }, flow }: Props & { way: Way }) {
  const copy = useWords()
  const comes = way !== 'write' && (reading.is === 'sending' || reading.is === 'waiting')
  return (
    <label className="col tight">
      <span className="small soft">{way === 'picture' ? copy.post.caption : copy.post.words}</span>
      <textarea
        className="field"
        placeholder={way === 'write' ? copy.post.placeholder : ''}
        value={words}
        readOnly={sending || comes}
        onChange={({ target }) => {
          flow.write(target.value)
        }}
        data-step="post.words"
      />
      {way === 'write' && <span className="small soft">{copy.post.anyLanguage}</span>}
    </label>
  )
}

function CityNeeded({ people, me }: { people: Member[]; me: PersonId }) {
  const copy = useWords()
  const others = people.filter(({ id }) => id !== me)
  return (
    <>
      {others.length > 0 && (
        <p>{copy.post.needCity({ names: others.map(({ name, callName }) => callName ?? name) })}</p>
      )}
      {others.length < people.length && (
        <>
          <p>{copy.post.needMyCity}</p>
          {/* A page beside this one, so that what they wrote stays. */}
          <a href="/me" target="_blank" className="big quiet" data-step="post.my-city">
            {copy.post.myCity}
          </a>
        </>
      )}
    </>
  )
}

function sendTo([circle, ...more]: string[], { onlyMe, to, reader }: Writing, copy: Said): string {
  if (onlyMe) return copy.memory.keep
  if (to === 'one') return reader ? copy.toOne.send({ name: reader.name }) : copy.toOne.whom
  if (circle === undefined) return copy.post.send
  return more.length === 0 ? copy.post.sendTo({ circle }) : copy.post.sendToMore({ count: more.length + 1 })
}

const membersOf = (circles: Writing['circles']) => circles.flatMap(({ members }) => members)

function TroubleNote({ why, onlyMe }: { why: Writing['trouble']; onlyMe: boolean }) {
  const [{ words: copy, langs }] = useLanguage()
  if (onlyMe && (why === 'signed_out' || why === 'not_found')) {
    return (
      <p role="alert" lang={langs.post.onlyMe[why]}>
        {copy.post.onlyMe[why]}
      </p>
    )
  }
  return (
    <p role="alert" lang={why ? langs.post.trouble[why] : undefined}>
      {why && copy.post.trouble[why]}
    </p>
  )
}

/** Sending the same again would only give the same answer. While it waits for somebody else's yes, they can try again. */
const isStuck = ({ trouble, notAllowed }: Writing) =>
  trouble === 'already_sent' || notAllowed.some(({ needsMyYes }) => needsMyYes)

function Send({ state, flow }: Props) {
  const [{ words: copy, langs }] = useLanguage()
  const { trouble, circles, chosen, sending, sentTo, cityNeeded } = state
  const nobody = nobodyIn(state)
  const theirs = chosen.filter((id) => !nobody.includes(id))
  const names = (ids: typeof chosen) => circles.filter(({ id }) => ids.includes(id)).map(({ name }) => name)
  return (
    <div className="col end">
      <TroubleNote why={trouble} onlyMe={state.onlyMe} />
      <NotYet
        {...state}
        circleName={(circleId) => names([circleId])[0]}
        callOf={(one) => nameIn(membersOf(circles), one)}
        allow={flow.allowChild}
        step="post.allow-child"
      />
      {trouble === 'already_sent' && <SeeSent to={whereItGoes(state)} />}
      {sending && <StillSending />}
      <CityNeeded people={cityNeeded} me={state.me.id} />
      {sentTo.length > 0 && <p>{copy.post.sentTo({ names: names(sentTo) })}</p>}
      {trouble === 'signed_out' && <SignInForm done={() => void flow.signedIn()} />}
      {trouble === 'check_needed' ? (
        <>
          <p className="small soft" lang={langs.ask.checkFirst}>
            {copy.ask.checkFirst}
          </p>
          <button
            className="big"
            lang={langs.post.agree}
            disabled={sending}
            onClick={() => void flow.agree()}
            data-step="post.agree"
          >
            {copy.post.agree}
          </button>
        </>
      ) : (
        !isStuck(state) && (
          <button
            className="big"
            disabled={sending || !isReadyToPost(state)}
            onClick={() => void flow.send()}
            data-step="post.send"
          >
            {sending ? (state.onlyMe ? copy.memory.keeping : copy.post.sending) : sendTo(names(theirs), state, copy)}
          </button>
        )
      )}
    </div>
  )
}
