import type { ThreadCard, ThreadId, TurnId } from '@anvaya/shared'
import { useEffect, useRef, useState } from 'react'
import type { ComponentProps } from 'react'
import { hasPrivateLink, isKnown, nameIn, useGathering } from '../../../web/src/flows'
import type { GatheringPage, Part } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said } from '../copy'
import { cameThen } from '../parts/at-first'
import { StoppedNote, StopTroubleNote } from '../parts/calm'
import { DeletedNote, DeletedScreen } from '../parts/delete-mine'
import { StoryIsHidden } from '../parts/hidden-stories'
import { NotNow, Page } from '../parts/page'
import { StopLink } from '../parts/private-link'
import { Story } from '../parts/story'
import { useOneSound } from '../parts/story-aloud'
import { IsOut } from '../parts/taking-out'
import { Title } from '../parts/title'
import { Link } from '../router'
import { useWayBack } from '../way-back'
import { StoppedScreen } from './sent'

type Flow = ReturnType<typeof useGathering>[1]
interface Props {
  page: GatheringPage
  flow: Flow
  /** They have just hidden a story. */
  isOut: () => void
}

/** A question with its story, and what the family added to it. */
export function GatheringScreen({ threadId, isNew = false }: { threadId: ThreadId; isNew?: boolean }) {
  const [state, flow] = useGathering(threadId)
  const [isOut, setIsOut] = useState(false)
  // Above the page, because that may be gone for them now.
  if (isOut) return <IsOut isStory />
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { parts, doing } = state.data
  const [main, ...added] = parts
  if (!main) return <NotNow show="not_found" again={() => void flow.open()} />
  // It was the one of this page, so nothing else is left here.
  const isAll = parts.some(({ thread, question }) => thread.id === threadId && question?.opensAt !== undefined)
  if (doing.is === 'stopped' && isAll) return <StoppedScreen how={doing.how} />
  if (doing.is === 'deleted' && doing.isAll) return <DeletedScreen />
  const out = () => {
    setIsOut(true)
  }
  return (
    <Gathering main={main} added={added} page={state.data} flow={flow} isOut={out} newOne={isNew ? threadId : null} />
  )
}

type AllProps = Props & { main: Part; added: Part[]; newOne: ThreadId | null }
function Gathering({ main, added, page, flow: told, isOut, newOne }: AllProps) {
  const copy = useWords()
  const { me, members, parts, circleId } = page
  const [hiddenAtFirst] = useState(() => hiddenIn(parts))
  const [waitedAtFirst] = useState(() => waitingForMeIn(page))
  const came = page.waitsForMe && cameThen(waitedAtFirst, page.waitsForMe.threadId)
  const back = useWayBack(`/circles/${circleId}`)
  const { flow, aloud } = useOneSound(told, circleId)
  const to = nameIn(members, main.thread.teller) ?? copy.somebody
  const from = main.thread.askedBy.personId === me.id ? null : (nameIn(members, main.thread.askedBy) ?? copy.somebody)
  return (
    <Page title={titleOf(main, from, to, copy)} back={back}>
      {came === 'first' && <WaitsForMe page={page} />}
      {main.thread.id === newOne && <Done text={copy.side.done.itsOwn} />}
      <Title thread={main.thread} titled={page.titled} flow={flow} />
      <One part={main} page={page} flow={flow} aloud={aloud} isOut={isOut} hiddenAtFirst={hiddenAtFirst} isMain />
      {added.map((part) => (
        <div
          key={part.thread.id}
          className="col side"
          data-step={part.thread.sideOf === undefined ? undefined : 'gathering.side'}
        >
          {part.thread.id === newOne && <Done text={copy.side.done.here} />}
          {main.story && isRepeated(part, parts) && part.isWaiting && !part.question?.opensAt ? (
            <AlsoWaiting part={part} page={page} />
          ) : (
            <One
              part={part}
              page={page}
              flow={flow}
              aloud={aloud}
              isOut={isOut}
              hiddenAtFirst={hiddenAtFirst}
              isMain={false}
              isRepeated={isRepeated(part, parts)}
            />
          )}
        </div>
      ))}
      <WhatCameOfIt page={page} flow={flow} />
      <Next main={main} page={page} />
      <Links page={page} />
      {hiddenIn(parts)
        .filter((id) => !hiddenAtFirst.includes(id))
        .map((id) => (
          <StoryIsHidden key={id} id={id} page={page} again={() => void flow.open()} />
        ))}
      {came === 'later' && <WaitsForMe page={page} />}
    </Page>
  )
}

/** Those of the reader's own stories that are hidden in this circle. */
const hiddenIn = (parts: Part[]): TurnId[] => parts.flatMap(({ story }) => (story?.isHiddenHere ? [story.id] : []))

const waitingForMeIn = ({ waitingFor, me }: GatheringPage): ThreadId[] =>
  waitingFor.filter(({ teller }) => teller.personId === me.id).map(({ threadId }) => threadId)

function WhatCameOfIt({ page: { doing }, flow }: Pick<Props, 'page' | 'flow'>) {
  if (doing.is === 'stopped') return <StoppedNote how={doing.how} />
  if (doing.is === 'deleted') return <DeletedNote />
  return <StopTroubleNote why={doing.is === 'refused' ? doing.why : null} again={() => void flow.open()} />
}

function titleOf({ question }: Part, from: string | null, to: string, copy: Said): string {
  if (!question) return copy.gathering.storyBy({ name: to })
  return from === null ? copy.listen.youAsked({ to }) : copy.listen.asks({ from, to })
}

/** What they added, in sight and said aloud by a screen reader. */
function Done({ text }: { text: string }) {
  const here = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    here.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <p ref={here} role="status" data-step="side.done">
      <b>{text}</b>
    </p>
  )
}

/** Somebody else was asked the same. Only seen for a typed question: nothing says it of a spoken one. */
function isRepeated({ thread, question }: Part, parts: Part[]): boolean {
  const same = parts.find((one) => one.question?.text && one.question.text === question?.text)
  return same !== undefined && same.thread.id !== thread.id
}

/** The story is told, so this one isn't urgent any more. */
function AlsoWaiting({ part: { thread }, page }: { part: Part; page: GatheringPage }) {
  const copy = useWords()
  if (page.waitsForMe?.threadId === thread.id) return null
  return (
    <p className="small soft" data-step="gathering.waiting-for">
      {copy.gathering.alsoWaitingFor({ name: nameIn(page.members, thread.teller) ?? copy.somebody })}
    </p>
  )
}

function WaitsForMe({ page: { waitsForMe, parts, members } }: Pick<Props, 'page'>) {
  const copy = useWords()
  if (!waitsForMe) return null
  const asked = parts.find(({ thread }) => thread.id === waitsForMe.threadId)?.thread.askedBy
  return (
    <section className="card strong" data-step="gathering.waits">
      <h2>{copy.gathering.waitsForYou({ name: (asked && nameIn(members, asked)) ?? copy.somebody })}</h2>
      <p>{copy.gathering.waitsText}</p>
      <Link to={`/threads/${waitsForMe.threadId}/tell`} className="big on-strong" data-step="listen.tell">
        {copy.tell.open}
      </Link>
    </section>
  )
}

/** Their child, or somebody else's, isn't in this circle any more. */
function KeptBack() {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <p className="card" role="status" lang={langs.ask.trouble.kept_back} data-step="gathering.kept-back">
      {copy.ask.trouble.kept_back}
    </p>
  )
}

function One({
  part,
  page,
  flow,
  aloud,
  isOut,
  hiddenAtFirst,
  isMain,
  isRepeated,
}: Props & Omit<ComponentProps<typeof Story>, keyof Props>) {
  const copy = useWords()
  const { thread, question, story, mayTell } = part
  const isMine = page.waitsForMe?.threadId === thread.id
  return (
    <>
      <Story {...{ part, page, flow, aloud, isOut, hiddenAtFirst, isMain, isRepeated }} />
      {mayTell && !isMine && (
        <Link to={`/threads/${thread.id}/tell`} className="big quiet" data-step="listen.tell">
          {copy.gathering.tellToo}
        </Link>
      )}
      {question?.isKeptBack && !story && <KeptBack />}
      {!isMine && <Waiting part={part} page={page} />}
    </>
  )
}

/** Nobody is waited for while nobody knows of the question. */
function Waiting({ part, page }: { part: Part; page: GatheringPage }) {
  const { thread, question, isWaiting, mayHandOver } = part
  const copy = useWords()
  if (!isWaiting || (question && !isKnown(question))) return null
  const name = nameIn(page.members, thread.teller) ?? copy.somebody
  return (
    <div className="card outlined" data-step="gathering.waiting-for">
      <h2>{copy.gathering.waitingFor({ name })}</h2>
      <p className="soft">{copy.gathering.waitingText}</p>
      {mayHandOver && (
        <Link to={`/ask?insteadOf=${thread.id}`} className="big quiet" data-step="gathering.somebody-else">
          {copy.gathering.somebodyElse}
        </Link>
      )}
      {hasPrivateLink(part, page.members) && <StopLink threadId={thread.id} name={name} />}
    </div>
  )
}

const askLink = (page: GatheringPage, more: Record<string, string>) =>
  `/ask?${new URLSearchParams({ circle: page.circleId, ...more }).toString()}`

/** What can come next. Only one of them is loud, and it keeps its room while their own story is hidden here. */
function Next({ main, page }: { main: Part; page: GatheringPage }) {
  const [{ words: copy, langs }] = useLanguage()
  const { mayAddSide, mayAskFurther } = page
  if (!main.story && !mayAddSide) return null
  return (
    <div className="col">
      {(mayAddSide || main.story?.isHiddenHere) && (
        <div className={`col tight ${mayAddSide ? '' : 'only-room'}`}>
          <Link to={`/threads/${main.thread.id}/side`} className="big" data-step="gathering.add-side">
            {copy.gathering.addSide}
          </Link>
          <span className="small soft middle" lang={langs.gathering.addSideText}>
            {copy.gathering.addSideText}
          </span>
        </div>
      )}
      {mayAskFurther && <AskFurther main={main} page={page} />}
      <Link to={askLink(page, { startedFrom: main.thread.id })} className="plain" data-step="gathering.new-story">
        {copy.gathering.newStory}
      </Link>
    </div>
  )
}

function AskFurther({ main: { thread, story }, page }: { main: Part; page: GatheringPage }) {
  const copy = useWords()
  const idea = story?.understanding?.nextQuestion ?? null
  const further = { person: thread.teller.personId, gathering: page.gatheringId, ...(idea !== null && { words: idea }) }
  return (
    <>
      {idea !== null && (
        <div className="card outlined">
          <span className="small soft">
            {copy.listen.next} · {copy.listen.nextByAi}
          </span>
          <p className="quote">{idea}</p>
        </div>
      )}
      <Link to={askLink(page, further)} className="big quiet" data-step="listen.ask-next">
        {copy.gathering.askFurther}
      </Link>
    </>
  )
}

function Links({ page: { startedFrom, ledTo, members } }: Pick<Props, 'page'>) {
  const copy = useWords()
  return (
    <>
      {startedFrom && <Others title={copy.gathering.startedFrom} cards={[startedFrom]} members={members} />}
      {ledTo.length > 0 && <Others title={copy.gathering.ledTo} cards={ledTo} members={members} />}
    </>
  )
}

type OthersProps = { title: string; cards: ThreadCard[] } & Pick<GatheringPage, 'members'>
function Others({ title, cards, members }: OthersProps) {
  const copy = useWords()
  return (
    <section className="col">
      <h2>{title}</h2>
      {cards.map((card) => (
        <Link key={card.id} to={`/threads/${card.id}`} className="card outlined" data-step="gathering.link">
          {card.title ??
            card.readAloud?.text ??
            card.question ??
            copy.gathering.storyBy({ name: nameIn(members, card.teller) ?? copy.somebody })}
        </Link>
      ))}
    </section>
  )
}
