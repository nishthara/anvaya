import type { Circle, Member, Profile, Reply } from '@anvaya/shared'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { nameIn, useTakingDown } from '../../../web/src/flows'
import type { RepliesPage, useReplies } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { arrived } from '../dates'
import { Opens } from './calm'
import { CheckNote } from './check-note'
import type { Sounds } from './files'
import { Said } from './inside'
import { OutOfCircle } from './out-of-circle'
import { SignInForm } from './sign-in-form'
import { SomethingWrong } from './something-wrong'
import { TakingOut } from './taking-out'

export interface AboutReplies {
  me: Profile
  members: Member[]
  sounds: Sounds
  page: RepliesPage
  flow: ReturnType<typeof useReplies>[1]
  circle: Pick<Circle, 'id' | 'name'>
}
interface OneProps extends AboutReplies {
  reply: Reply
  /** They have taken it out. Did they say that it feels unsafe? */
  wasUnsafe: (isUnsafe: boolean) => void
}

/** What somebody said there: who, when, their words or their voice, and what can be done with it. */
export function OneReply({ reply, page, flow, circle, me, members, sounds, wasUnsafe }: OneProps) {
  const [{ words: copy, tag }] = useLanguage()
  const isMine = reply.author.personId === me.id
  const name = isMine ? copy.replies.you : (nameIn(members, reply.author) ?? copy.somebody)
  const again = () => void flow.open()
  return (
    <>
      <p className="row">
        <b className="grow">{name}</b>
        <span className="small soft">{arrived(reply.at, copy.dates, tag)}</span>
      </p>
      <Said thing={reply} sounds={sounds} />
      {isMine && (
        <>
          <CheckNote check={reply.check} what={{ kind: 'post', id: reply.id }} again={again} />
          <OutOfCircle lines={reply.takenDown} circles={[circle]} media={reply.media} again={again} isReply />
          {reply.opensAt !== undefined && (
            <Opens at={reply.opensAt} isStopping={page.doing === 'working'} stop={() => void flow.remove(reply.id)} />
          )}
        </>
      )}
      <Trouble reply={reply} page={page} again={again} />
      <More name={name} isMine={isMine}>
        {isMine ? (
          <Delete reply={reply} page={page} flow={flow} />
        ) : (
          <OfSomebodyElse reply={reply} name={name} me={me} circle={circle} flow={flow} wasUnsafe={wasUnsafe} />
        )}
      </More>
    </>
  )
}

function Trouble({ reply, page: { trouble }, again }: { reply: Reply; page: RepliesPage; again: () => void }) {
  const { replies: copy } = useWords()
  if (trouble?.of !== reply.id) return null
  return (
    <>
      <p role="alert">{copy.trouble[trouble.why]}</p>
      {trouble.why === 'signed_out' && <SignInForm done={again} />}
    </>
  )
}

function More({ name, isMine, children }: { name: string; isMine: boolean; children: ReactNode }) {
  const { replies: copy } = useWords()
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button
        className="plain small"
        aria-expanded={isOpen}
        aria-label={isMine ? copy.moreOfMine : copy.moreOf({ name })}
        onClick={() => {
          setIsOpen(!isOpen)
        }}
        data-step="replies.more"
      >
        {copy.more}
      </button>
      {isOpen && children}
    </>
  )
}

/** It asks once more, because there is no way back. */
function Delete({ reply, page, flow }: { reply: Reply; page: RepliesPage; flow: AboutReplies['flow'] }) {
  const copy = useWords()
  const [isAsking, setIsAsking] = useState(false)
  return (
    <>
      <button
        className="plain"
        aria-expanded={isAsking}
        onClick={() => {
          setIsAsking(!isAsking)
        }}
        data-step="replies.delete"
      >
        {copy.replies.delete}
      </button>
      {isAsking && (
        <div className="card">
          <p>{copy.replies.sure}</p>
          <button
            className="big"
            disabled={page.doing === 'working'}
            onClick={() => void flow.remove(reply.id)}
            data-step="replies.yes-delete"
          >
            {copy.mine.yes.delete}
          </button>
        </div>
      )}
    </>
  )
}

interface ElseProps extends Pick<OneProps, 'me' | 'circle' | 'flow' | 'reply' | 'wasUnsafe'> {
  name: string
}
/** What they can take out is looked up only once they open it. */
function OfSomebodyElse({ reply, name, me, circle, flow, wasUnsafe }: ElseProps) {
  const [state, taking] = useTakingDown({ kind: 'post', id: reply.id }, [circle.id])
  return (
    <>
      <SomethingWrong what={{ kind: 'post', id: reply.id }} by={reply.author} me={me} />
      <div className="col kept-free">
        {state.show === 'ready' && (
          <TakingOut
            page={state.data}
            take={(circleId, since, isUnsafe) => {
              void taking.take(circleId, since).then((isOut) => {
                if (!isOut) return
                wasUnsafe(isUnsafe)
                flow.tookOut(reply.id)
              })
            }}
            name={name}
          />
        )}
      </div>
    </>
  )
}
