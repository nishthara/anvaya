import type { Check, CircleId, ForChild, HasReplies, Letter, Memory, Named, Post, SafetyThing } from '@anvaya/shared'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { canTakeBack, nameIn, useSounds, useTakingDown, useThing } from '../../../web/src/flows'
import type { Stopped, Thing, ThingPage, Which } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said as Copy } from '../copy'
import { happenedOn } from '../dates'
import { StoppedNote } from '../parts/calm'
import { CheckNote } from '../parts/check-note'
import type { Sounds } from '../parts/files'
import { HeldPage, HeldWhile, useHeld } from '../parts/has-changed'
import { Inside, Said } from '../parts/inside'
import { ThisToJustMe } from '../parts/just-me'
import { AboutLetter } from '../parts/letter'
import { PutIntoAMemory } from '../parts/memory'
import { MyPost, TakeAway, Trouble } from '../parts/mine'
import { OutOfCircle } from '../parts/out-of-circle'
import { NotNow, Page } from '../parts/page'
import { Replies } from '../parts/replies'
import type { Landing } from '../parts/replies'
import { SomethingWrong } from '../parts/something-wrong'
import { IsOut, TakingOut } from '../parts/taking-out'
import type { Taking } from '../parts/taking-out'
import { WhoSees } from '../parts/who-sees'
import { Link } from '../router'
import { useWayBack } from '../way-back'

type Seen = Pick<ThingPage, 'me' | 'members' | 'circles'> & {
  sounds: Sounds
  again: () => void
  /** Where the page they come from shows it. */
  circleIds: CircleId[]
  /** They have just replied to it. */
  landsAt: Landing | null
  /** What they can take out of a circle here. `not_known` as long as it isn't, or null where they come from no circle. */
  taking: Taking | 'not_known' | null
}
interface ThingProps {
  which: Which
  /** Where the page they come from shows it. */
  circleIds?: CircleId[]
  landsAt?: Landing | null
}

/** A post, a letter or a memory by itself. */
export function ThingScreen({ which, circleIds = [], landsAt = null }: ThingProps) {
  const about = { circleIds, landsAt }
  if (which.kind === 'letter' || circleIds.length === 0) return <OneThing which={which} taking={null} {...about} />
  return <Takeable what={which} {...about} />
}

/** Above the thing, because that is gone for them once they took it out. */
type About = Pick<Seen, 'circleIds' | 'landsAt'>
function Takeable({ what, ...about }: About & { what: Exclude<Which, { kind: 'letter' }> }) {
  const [state, flow] = useTakingDown(what, about.circleIds)
  const [isOut, setIsOut] = useState(false)
  if (isOut) return <IsOut />
  const take: Taking['take'] = (circleId, since) => {
    void flow.take(circleId, since).then(setIsOut)
  }
  const taking = state.show === 'ready' ? { page: state.data, take } : 'not_known'
  return <OneThing which={what} taking={taking} alsoOpen={() => void flow.open()} {...about} />
}

interface OneThingProps extends Pick<Seen, 'taking' | 'circleIds' | 'landsAt'> {
  which: Which
  /** What was loaded beside it, for whoever had to sign in or had no connection. */
  alsoOpen?: () => void
}
function OneThing({ which, alsoOpen, ...about }: OneThingProps) {
  const [state, flow] = useThing(which)
  const copy = useWords()
  const sounds = useSounds()
  const again = () => {
    alsoOpen?.()
    void flow.open()
  }
  if (state.show !== 'ready') return <NotNow show={state.show} again={again} />
  const { me, members, circles, thing } = state.data
  const seen = { me, members, circles, sounds, again, ...about }
  if (state.data.doing.is === 'taken_away') return <Gone thing={thing} how={state.data.doing.how} />
  switch (thing.kind) {
    case 'post':
      return (
        <PostPage post={thing.post} seen={seen}>
          {thing.post.circles && <MyPost post={thing.post} page={state.data} flow={flow} />}
        </PostPage>
      )
    case 'letter':
      return (
        <LetterPage letter={thing.letter} seen={seen}>
          <AboutLetter letter={thing.letter} page={state.data} flow={flow} />
        </LetterPage>
      )
    case 'memory':
      return (
        <MemoryPage memory={thing.memory} seen={seen}>
          {thing.memory.circles && (
            <>
              <WhoSees thing={thing.memory} page={state.data} flow={flow} />
              <Link to={`/memories/${thing.memory.id}/change`} className="big quiet" data-step="thing.change">
                {copy.mine.change}
              </Link>
              <TakeAway how="delete" page={state.data} flow={flow} />
              <Trouble page={state.data} flow={flow} />
            </>
          )}
        </MemoryPage>
      )
  }
}

function Gone({ thing, how }: { thing: Thing; how: Stopped }) {
  const copy = useWords()
  const isForAll = thing.kind !== 'letter' || canTakeBack(thing.letter)
  return (
    <Page title={copy.mine.gone.title}>
      {how === 'gone' ? (
        <p className="soft">{isForAll ? copy.mine.gone.text : copy.mine.gone.removed}</p>
      ) : (
        <StoppedNote how={how} />
      )}
      <Link to="/" className="big end" data-step="thing.gone">
        {copy.sent.done}
      </Link>
    </Page>
  )
}

/** Null for themselves. */
const whoIs = ({ me, members }: Seen, who: Named, copy: Copy) =>
  who.personId === me.id ? null : (nameIn(members, who) ?? copy.somebody)

function fromWhom(name: string | null, { yourLetter, letterFrom }: Copy['thing']): string {
  return name === null ? yourLetter : letterFrom({ name })
}

function toWhom({ to }: Letter, seen: Seen, copy: Copy): string {
  if (!to) return copy.thing.toAll
  const name = whoIs(seen, to, copy)
  return name === null ? copy.thing.toYou : copy.thing.to({ name })
}

function PostPage({ post, seen, children }: { post: Post; seen: Seen; children: ReactNode }) {
  const [{ words: copy, tag }] = useLanguage()
  const { happened, changed, circles, forChild } = post
  const back = useWayBack(circleOr(circles?.[0]))
  const by = whoIs(seen, post.author, copy)
  const title = by ?? copy.thing.yours
  const held = useHeld(title, post, by === null, seen.sounds)
  return (
    <HeldPage held={held} title={title} back={back}>
      <HeldWhile held={held}>
        <About forChild={forChild}>
          {happened && <span>{happenedOn(happened, tag)}</span>}
          {changed && <span>{copy.thing.changed}</span>}
          {circles?.length === 0 && <span>{copy.thing.private}</span>}
        </About>
        <Checked thing={post} what={{ kind: 'post', id: post.id }} again={seen.again} />
        <OutOfCircle lines={post.takenDown} media={post.media} {...seen} />
        <Said thing={post} sounds={seen.sounds} />
      </HeldWhile>
      <Under to={{ kind: 'post', id: post.id }} sharedIn={circles} seen={seen}>
        {children}
        <PutIntoAMemory what={{ kind: 'post', id: post.id }} />
        <ThisToJustMe what={{ kind: 'post', id: post.id }} thing={post} by={post.author} seen={seen} />
        <Beside what={{ kind: 'post', id: post.id }} by={post.author} seen={seen} />
      </Under>
    </HeldPage>
  )
}

/** Before it has for somebody, its sender can still take it back. */
const hasArrived = ({ deliveries }: Letter) => deliveries?.some(({ status }) => status === 'landed') ?? true

function LetterPage({ letter, seen, children }: { letter: Letter; seen: Seen; children: ReactNode }) {
  const copy = useWords()
  const back = useWayBack(circleOr(letter.circles[0]))
  return (
    <Page title={fromWhom(whoIs(seen, letter.from, copy), copy.thing)} back={back}>
      <About forChild={letter.forChild}>
        <span>{toWhom(letter, seen, copy)}</span>
      </About>
      <Checked thing={letter} what={{ kind: 'letter', id: letter.id }} again={seen.again} />
      <OutOfCircle lines={letter.takenDown} media={letter.media} {...seen} />
      <Said thing={letter} sounds={seen.sounds} />
      {children}
      {hasArrived(letter) && <PutIntoAMemory what={{ kind: 'letter', id: letter.id }} />}
      {hasArrived(letter) && (
        <ThisToJustMe what={{ kind: 'letter', id: letter.id }} thing={letter} by={letter.from} seen={seen} />
      )}
      <SomethingWrong what={{ kind: 'letter', id: letter.id }} by={letter.from} me={seen.me} />
    </Page>
  )
}

function Nothing({ isMine }: { isMine: boolean }) {
  const [{ words, langs }] = useLanguage()
  if (isMine) return <p className="soft">{words.thing.empty}</p>
  return (
    <p className="soft" lang={langs.thing.nothingForYou}>
      {words.thing.nothingForYou}
    </p>
  )
}

function MemoryPage({ memory, seen, children }: { memory: Memory; seen: Seen; children: ReactNode }) {
  const [{ words: copy, tag }] = useLanguage()
  const { title, owner, happened, changed, text, things, someForOthers, circles } = memory
  const by = whoIs(seen, owner, copy)
  const back = useWayBack(circleOr(circles?.[0]))
  const held = useHeld(title, [by, memory], by === null, seen.sounds)
  return (
    <HeldPage held={held} title={title} back={back}>
      <HeldWhile held={held}>
        <About>
          <span>{by === null ? copy.thing.yourMemory : copy.thing.memoryBy({ name: by })}</span>
          {happened && <span>{happenedOn(happened, tag)}</span>}
          {changed && <span>{copy.thing.changed}</span>}
        </About>
        <Checked thing={memory} what={{ kind: 'memory', id: memory.id }} again={seen.again} />
        <OutOfCircle lines={memory.takenDown} media={things.flatMap(({ media }) => media ?? [])} {...seen} />
        {text && <p className="quote">{text}</p>}
        {!text && things.length === 0 && !someForOthers && <Nothing isMine={by === null} />}
        {things.map((thing) => (
          <Inside key={thing.id} thing={thing} sounds={seen.sounds} />
        ))}
        {someForOthers && <p className="soft">{copy.thing.more}</p>}
      </HeldWhile>
      <Under to={{ kind: 'memory', id: memory.id }} sharedIn={circles} seen={seen}>
        {children}
        <ThisToJustMe what={{ kind: 'memory', id: memory.id }} thing={memory} by={owner} seen={seen} />
        <Beside what={{ kind: 'memory', id: memory.id }} by={owner} seen={seen} />
      </Under>
    </HeldPage>
  )
}

interface UnderProps {
  to: HasReplies
  /** Only its owner is told. */
  sharedIn: CircleId[] | null | undefined
  seen: Seen
  children: ReactNode
}
/** The replies, and what stands below them. Whoever comes from no list is asked in no circle: we look in each of theirs. */
function Under({ to, sharedIn, seen, children }: UnderProps) {
  const { circles, circleIds, landsAt, me, members, sounds } = seen
  const shownIn = sharedIn ?? (circleIds.length > 0 ? circleIds : circles.map(({ id }) => id))
  return (
    <Replies
      to={to}
      circles={circles.filter(({ id }) => shownIn.includes(id))}
      isGuessed={!sharedIn && circleIds.length === 0}
      landsAt={landsAt}
      {...{ me, members, sounds }}
    >
      {children}
    </Replies>
  )
}

/** Below somebody else's. What needs an answer first comes last, into a place kept free, so nothing moves under a finger. */
function Beside({ what, by, seen }: { what: SafetyThing; by: Named; seen: Seen }) {
  const copy = useWords()
  const name = whoIs(seen, by, copy)
  if (name === null) return null
  return (
    <>
      <SomethingWrong what={what} by={by} me={seen.me} />
      {seen.taking && (
        <div className="col kept-free">{seen.taking !== 'not_known' && <TakingOut {...seen.taking} name={name} />}</div>
      )}
    </>
  )
}

/** Where it belongs, for whoever comes from nowhere else. */
const circleOr = (circleId: string | undefined) => (circleId === undefined ? '/' : `/circles/${circleId}`)

function About({ forChild, children }: { forChild?: ForChild | undefined; children: ReactNode }) {
  const copy = useWords()
  return (
    <p className="small soft about">
      {forChild && <span>{copy.forChild({ name: forChild.name })}</span>}
      {children}
    </p>
  )
}

interface CheckedProps {
  thing: { check?: Check | undefined; forChild?: ForChild | undefined }
  what: SafetyThing
  again: () => void
}
function Checked({ thing: { check, forChild }, what, again }: CheckedProps) {
  return <CheckNote check={check} forChild={forChild !== undefined} what={what} again={again} />
}
