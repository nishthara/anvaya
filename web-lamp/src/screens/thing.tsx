import type { Check, CircleId, ForChild, Letter, Media, Memory, Named, Post, SafetyThing } from '@anvaya/shared'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { canTakeBack, nameIn, useSounds, useTakingDown, useThing } from '../../../web/src/flows'
import type { Stopped, Thing, ThingPage, Which } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said } from '../copy'
import { happenedOn } from '../../../web-grey/src/dates'
import { StoppedNote } from '../parts/calm'
import { CheckNote } from '../parts/check-note'
import { Files } from '../parts/files'
import type { Sounds } from '../parts/files'
import { AboutLetter } from '../parts/letter'
import { MyPost, TakeAway, Trouble } from '../parts/mine'
import { OutOfCircle } from '../parts/out-of-circle'
import { NotNow, Page } from '../parts/page'
import { SomethingWrong } from '../parts/something-wrong'
import { IsOut, TakingOut } from '../parts/taking-out'
import type { Taking } from '../parts/taking-out'
import { figureFrom } from '../puppets/who'
import { WhoSees } from '../parts/who-sees'
import { Link } from '../../../web-grey/src/router'

type Seen = Pick<ThingPage, 'me' | 'members' | 'circles'> & {
  sounds: Sounds
  again: () => void
  /** What they can take out of a circle here. `loading` until that is known, or null when they can't. */
  taking: Taking | 'loading' | null
}
interface ThingProps {
  which: Which
  /** Where the page they come from shows it. */
  circleIds?: CircleId[]
}

/** A post, a letter or a memory by itself. */
export function ThingScreen({ which, circleIds = [] }: ThingProps) {
  if (which.kind === 'letter' || circleIds.length === 0)
    return <OneThing which={which} taking={null} alsoOpen={() => undefined} />
  return <Takeable what={which} circleIds={circleIds} />
}

/** Above the thing, because that is gone for them once they took it out. */
function Takeable({ what, circleIds }: { what: Exclude<Which, { kind: 'letter' }>; circleIds: CircleId[] }) {
  const [state, flow] = useTakingDown(what, circleIds)
  const [isOut, setIsOut] = useState(false)
  if (isOut) return <IsOut />
  const take: Taking['take'] = (circleId, since) => {
    void flow.take(circleId, since).then(setIsOut)
  }
  const known = state.show === 'ready' ? { page: state.data, take } : null
  return (
    <OneThing which={what} taking={state.show === 'loading' ? 'loading' : known} alsoOpen={() => void flow.open()} />
  )
}

interface OneThingProps {
  which: Which
  taking: Seen['taking']
  /** Whoever has just signed in here needs that as well. */
  alsoOpen: () => void
}
function OneThing({ which, taking, alsoOpen }: OneThingProps) {
  const [state, flow] = useThing(which)
  const sounds = useSounds()
  if (state.show !== 'ready') {
    const again = () => {
      void flow.open()
      alsoOpen()
    }
    return <NotNow show={state.show} again={again} />
  }
  const { me, members, circles, thing } = state.data
  const seen = { me, members, circles, sounds, taking, again: () => void flow.open() }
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
              <Trouble page={state.data} flow={flow} />
              <TakeAway how="delete" page={state.data} flow={flow} />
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
    <Page title={copy.mine.gone.title} quiet>
      {how === 'gone' ? (
        <p className="soft">{isForAll ? copy.mine.gone.text : copy.mine.gone.removed}</p>
      ) : (
        <StoppedNote how={how} />
      )}
      <Link to="/" className="press" data-step="thing.gone">
        {copy.sent.done}
      </Link>
    </Page>
  )
}

/** Null for themselves. */
const whoIs = ({ me, members }: Seen, who: Named, copy: Said) =>
  who.personId === me.id ? null : (nameIn(members, who) ?? copy.somebody)

function fromWhom(name: string | null, { yourLetter, letterFrom }: Said['thing']): string {
  return name === null ? yourLetter : letterFrom({ name })
}

function toWhom({ to }: Letter, seen: Seen, copy: Said): string {
  if (!to) return copy.thing.toAll
  const name = whoIs(seen, to, copy)
  return name === null ? copy.thing.toYou : copy.thing.to({ name })
}

function PostPage({ post, seen, children }: { post: Post; seen: Seen; children: ReactNode }) {
  const [{ words: copy, tag }] = useLanguage()
  const { happened, changed, circles, forChild } = post
  return (
    <Page
      title={whoIs(seen, post.author, copy) ?? copy.thing.yours}
      back={backTo(circles?.[0])}
      who={figureFrom(seen.members, post.author)}
      scene={
        <About forChild={forChild}>
          {happened && <span>{happenedOn(happened, tag)}</span>}
          {changed && <span>{copy.thing.changed}</span>}
          {circles?.length === 0 && <span>{copy.thing.private}</span>}
        </About>
      }
    >
      <Checked thing={post} what={{ kind: 'post', id: post.id }} again={seen.again} />
      <OutOfCircle lines={post.takenDown} media={post.media} {...seen} />
      <Said thing={post} sounds={seen.sounds} />
      {children}
      <Beside what={{ kind: 'post', id: post.id }} by={post.author} seen={seen} />
    </Page>
  )
}

/** So few letters can be so large that they fill the page. */
const SHORT = 180

function LetterPage({ letter, seen, children }: { letter: Letter; seen: Seen; children: ReactNode }) {
  const copy = useWords()
  return (
    <Page
      title={fromWhom(whoIs(seen, letter.from, copy), copy.thing)}
      back={backTo(letter.circles[0])}
      who={figureFrom(seen.members, letter.from)}
      scene={
        <About forChild={letter.forChild}>
          <span>{toWhom(letter, seen, copy)}</span>
        </About>
      }
    >
      <Checked thing={letter} what={{ kind: 'letter', id: letter.id }} again={seen.again} />
      <OutOfCircle lines={letter.takenDown} media={letter.media} {...seen} />
      <div className={`the-letter ${(letter.text?.length ?? 0) > SHORT ? '' : 'is-short'}`}>
        <Said thing={letter} sounds={seen.sounds} />
      </div>
      <div className="letters-end">
        {children}
        <SomethingWrong what={{ kind: 'letter', id: letter.id }} by={letter.from} me={seen.me} />
      </div>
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
  const { title, owner, happened, text, things, someForOthers, circles } = memory
  const by = whoIs(seen, owner, copy)
  return (
    <Page
      title={title}
      back={backTo(circles?.[0])}
      who={figureFrom(seen.members, owner)}
      scene={
        <About>
          <span>{by === null ? copy.thing.yourMemory : copy.thing.memoryBy({ name: by })}</span>
          {happened && <span>{happenedOn(happened, tag)}</span>}
        </About>
      }
    >
      <Checked thing={memory} what={{ kind: 'memory', id: memory.id }} again={seen.again} />
      <OutOfCircle lines={memory.takenDown} media={things.flatMap(({ media }) => media ?? [])} {...seen} />
      {text && <p className="large written">{text}</p>}
      {!text && things.length === 0 && !someForOthers && <Nothing isMine={by === null} />}
      {things.map((thing) => (
        <Inside key={thing.id} thing={thing} sounds={seen.sounds} />
      ))}
      {someForOthers && <p className="soft">{copy.thing.more}</p>}
      {children}
      <Beside what={{ kind: 'memory', id: memory.id }} by={owner} seen={seen} />
    </Page>
  )
}

/** Below somebody else's. It waits until all of it is known, so that nothing moves under a finger. */
function Beside({ what, by, seen }: { what: SafetyThing; by: Named; seen: Seen }) {
  const copy = useWords()
  const name = whoIs(seen, by, copy)
  if (name === null || seen.taking === 'loading') return null
  return (
    <>
      {seen.taking && <TakingOut {...seen.taking} name={name} />}
      <SomethingWrong what={what} by={by} me={seen.me} />
    </>
  )
}

const backTo = (circleId: string | undefined) => (circleId === undefined ? '/' : `/circles/${circleId}`)

function Inside({ thing: { post, letter, media, turn }, sounds }: { thing: Memory['things'][number]; sounds: Sounds }) {
  const copy = useWords()
  if (media) return <Files media={[media]} sounds={sounds} />
  if (turn) {
    return (
      <Link to={`/threads/${turn.threadId}`} className="word large">
        {copy.thing.conversation}
      </Link>
    )
  }
  const said = post ?? letter
  return said && <Said thing={said} sounds={sounds} />
}

function About({ forChild, children }: { forChild?: ForChild | undefined; children: ReactNode }) {
  const copy = useWords()
  return (
    <p className="about">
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

function Said({ thing: { text, textFrom, media }, sounds }: { thing: SaidThing; sounds: Sounds }) {
  const copy = useWords()
  return (
    <>
      {text !== null && (
        <p className="large written" data-step="thing.words">
          {text}
        </p>
      )}
      {textFrom && <p className="small soft">{copy.thing.textFrom[textFrom]}</p>}
      <Files media={media} sounds={sounds} />
    </>
  )
}
interface SaidThing {
  text: string | null
  textFrom?: Post['textFrom']
  media: Media[]
}
