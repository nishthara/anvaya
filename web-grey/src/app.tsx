import { ChildId, CircleId, LetterId, MemoryId, PostId, ThreadId, TurnId } from '@anvaya/shared'
import type { HasReplies } from '@anvaya/shared'
import { Fragment, useEffect } from 'react'
import type { ReactNode } from 'react'
import { isAnybodys, useChildsPhone, useWhoIsHere } from '../../web/src/flows'
import type { CanBePutIn } from '../../web/src/flows'
import { useLanguage } from './copy'
import { NeedHelp } from './parts/help'
import { NothingHere } from './parts/nothing-here'
import { goTo, useAddress } from './router'
import { AdminScreen } from './screens/admin'
import { AloudScreen } from './screens/aloud'
import { AnswerScreen } from './screens/answer'
import { AskScreen } from './screens/ask'
import { BlockingScreen } from './screens/blocking'
import { ChildViewScreen } from './screens/child-view'
import { CareScreen } from './screens/care'
import { ChangeMemoryScreen } from './screens/change-memory'
import { ChildScreen } from './screens/child'
import { ChildrenScreen } from './screens/children'
import { CloseAccountScreen } from './screens/close-account'
import { ComeBackScreen } from './screens/come-back'
import { CircleScreen } from './screens/circle'
import { EverythingNewScreen } from './screens/everything-new'
import { ForTheShelfScreen } from './screens/for-the-shelf'
import { DeleteCircleScreen } from './screens/delete-circle'
import { DeletedCirclesScreen } from './screens/deleted-circles'
import { GatheringScreen } from './screens/gathering'
import { CirclesScreen } from './screens/circles'
import { HomeScreen } from './screens/home'
import { InviteScreen } from './screens/invite'
import { JoinScreen } from './screens/join'
import { JustMeScreen } from './screens/just-me'
import { LettersScreen } from './screens/letters'
import { MeScreen } from './screens/me'
import { MyTagScreen } from './screens/my-tag'
import { MyVoiceScreen } from './screens/my-voice'
import { NewMemoryScreen } from './screens/new-memory'
import { NewPasswordScreen } from './screens/new-password'
import { OurWordsScreen } from './screens/our-words'
import { PostScreen } from './screens/post'
import { PutInMemoryScreen } from './screens/put-in-memory'
import { ReplyScreen } from './screens/reply'
import { ReportScreen } from './screens/report'
import { ReportsScreen } from './screens/reports'
import { SayToScreen } from './screens/say-to'
import { SideScreen } from './screens/side'
import { SignUpScreen } from './screens/sign-up'
import { TakenOutScreen } from './screens/taken-out'
import { TalkingScreen } from './screens/talking'
import { TellScreen } from './screens/tell'
import type { Landing } from './parts/replies'
import { ThingScreen } from './screens/thing'
import { WaysInScreen } from './screens/ways-in'

const PLACES = new Map<string, ReactNode>([
  ['/', <HomeScreen key="/" />],
  ['/just-me', <JustMeScreen key="/just-me" />],
  ['/circles', <CirclesScreen key="/circles" />],
  ['/new', <EverythingNewScreen key="/new" />],
  ['/me', <MeScreen key="/me" />],
  ['/me/timeline', <NowJustMe key="/me/timeline" />],
  ['/me/memory', <NewMemoryScreen key="/me/memory" />],
  ['/me/voice', <MyVoiceScreen key="/me/voice" />],
  ['/talk', <TalkingScreen key="/talk" />],
  ['/letters', <LettersScreen key="/letters" />],
  ['/me/deleted-circles', <DeletedCirclesScreen key="/me/deleted-circles" />],
  ['/me/close', <CloseAccountScreen key="/me/close" />],
  ['/come-back', <ComeBackScreen key="/come-back" />],
  ['/me/ways-in', <WaysInScreen key="/me/ways-in" />],
  ['/me/reports', <ReportsScreen key="/me/reports" />],
  ['/me/taken-out', <TakenOutScreen key="/me/taken-out" />],
  ['/me/blocked', <BlockingScreen key="/me/blocked" />],
  ['/admin', <AdminScreen key="/admin" />],
  ['/answer', <AnswerScreen key="/answer" />],
  ['/join', <JoinScreen key="/join" />],
  ['/reset-password', <NewPasswordScreen key="/reset-password" />],
  ['/sign-up', <SignUpScreen key="/sign-up" />],
])

const OF_A_CIRCLE = new Map<string | undefined, typeof CircleScreen>([
  ['care', CareScreen],
  ['invite', InviteScreen],
  ['words', OurWordsScreen],
  ['delete', DeleteCircleScreen],
  ['aloud', AloudScreen],
  ['who', MyTagScreen],
])

/** Whoever kept the address of the page that was there before. */
function NowJustMe() {
  useEffect(() => {
    goTo('/just-me', { instead: true })
  }, [])
  return null
}

export function App() {
  const [{ isReady }] = useLanguage()
  const isAChilds = useChildsPhone()
  // Or English is there for a moment, before the words of another language.
  const page = isReady && (isAChilds ? <ChildViewScreen /> : <TheirPlace />)
  return (
    <>
      {!isAChilds && <WhomToCall />}
      {page}
    </>
  )
}

/**
 * Above every page and not in it, so that it is there before anything has loaded, stays in its place, and stays open while
 * the page below is drawn anew. On another page it is closed again.
 */
function WhomToCall() {
  const { pathname } = new URL(useAddress(), window.location.origin)
  return <NeedHelp key={pathname} />
}

/** What somebody typed into a page goes with them. */
function TheirPlace() {
  const { pathname } = new URL(useAddress(), window.location.origin)
  const who = useWhoIsHere()
  return (
    <Fragment key={isAnybodys(pathname) ? 'anybody' : who}>
      <Place />
    </Fragment>
  )
}

function Place() {
  const address = useAddress()
  const { pathname, searchParams } = new URL(address, window.location.origin)
  const putIn = pathname === '/me/memory' ? whatToPutIn(searchParams) : null
  if (putIn) return <PutInMemoryScreen key={address} what={putIn} />
  const place = PLACES.get(pathname)
  if (place) return place
  const given = (name: string) => searchParams.get(name) ?? undefined
  if (pathname === '/ask') {
    const start = {
      ...{ personId: given('person'), circleId: given('circle'), words: given('words') },
      ...{ gatheringId: given('gathering'), startedFrom: given('startedFrom'), insteadOf: given('insteadOf') },
      childId: given('child'),
    }
    return <AskScreen key={address} start={start} />
  }
  if (pathname === '/children') {
    return <ChildrenScreen key={address} from={CircleId.safeParse(given('circle')).data} />
  }
  if (pathname === '/post') {
    const from = { circleId: given('circle'), childId: given('child'), personId: given('person') }
    return <PostScreen key={address} {...from} onlyMe={given('only') === 'me'} />
  }
  if (pathname === '/report') return <ReportScreen key={address} asked={searchParams} />
  return <OneOf pathname={pathname} asked={searchParams} />
}

interface More {
  /** What follows in the address, as in `/children/:id/:then/:which`. */
  then: string | undefined
  which: string | undefined
  isNew: boolean
  /** `?replied=`, the circle whose last reply they come for. */
  repliedIn: string | null
  /** `?in=`, where the page they come from shows it. */
  circleIds: CircleId[]
  /** `?from=`, where "back" leads. */
  from: string | null
}
type Show = (id: string, more: More) => ReactNode

/** Pages of one thing, by the first word of their address. */
const ONE = new Map<string, Show>([
  [
    'circles',
    withId(CircleId, (id, { then }) => {
      const Screen = OF_A_CIRCLE.get(then) ?? CircleScreen
      return <Screen key={id} circleId={id} />
    }),
  ],
  [
    'threads',
    withId(ThreadId, (id, { then, isNew }) => {
      if (then === 'tell') return <TellScreen key={id} threadId={id} />
      if (then === 'say') return <SayToScreen key={id} threadId={id} />
      if (then === 'side') return <SideScreen key={id} threadId={id} />
      return <GatheringScreen key={id} threadId={id} isNew={isNew} />
    }),
  ],
  [
    'posts',
    withId(PostId, (id, { then, ...more }) => {
      if (then === 'reply') return <ToReply to={{ kind: 'post', id }} {...more} />
      return <ThingScreen key={id} which={{ kind: 'post', id }} circleIds={more.circleIds} landsAt={landingOf(more)} />
    }),
  ],
  [
    'letters',
    withId(LetterId, (id, { then, ...more }) => {
      if (then === 'reply') return <ToReply to={{ kind: 'letter', id }} {...more} />
      return (
        <ThingScreen key={id} which={{ kind: 'letter', id }} circleIds={more.circleIds} landsAt={landingOf(more)} />
      )
    }),
  ],
  [
    'memories',
    withId(MemoryId, (id, { then, ...more }) => {
      if (then === 'change') return <ChangeMemoryScreen key={id} memoryId={id} />
      if (then === 'reply') return <ToReply to={{ kind: 'memory', id }} {...more} />
      return (
        <ThingScreen key={id} which={{ kind: 'memory', id }} circleIds={more.circleIds} landsAt={landingOf(more)} />
      )
    }),
  ],
  [
    'children',
    withId(ChildId, (id, { then, which }) => {
      const story = then === 'stories' ? TurnId.safeParse(which) : null
      if (story?.success) return <ForTheShelfScreen key={story.data} childId={id} turnId={story.data} />
      return <ChildScreen key={id} childId={id} />
    }),
  ],
])

/** Which reply the page opens at: the one they have just sent, or the last in that circle. */
const landingOf = ({ isNew, repliedIn }: Pick<More, 'isNew' | 'repliedIn'>): Landing | null =>
  isNew ? { reply: 'mine' } : repliedIn === null ? null : { reply: 'last', circleId: repliedIn }

/** A reply goes to one circle, so an address without one leads nowhere. */
function ToReply({ to, circleIds: [first, ...others], from }: Pick<More, 'circleIds' | 'from'> & { to: HasReplies }) {
  if (first === undefined) return <NothingHere />
  return <ReplyScreen key={`${to.id} ${first}`} to={to} circleIds={[first, ...others]} from={from} />
}

interface Reads<T> {
  safeParse: (given: string) => { success: true; data: T } | { success: false }
}
/** Nothing for an address that can't be one. */
function withId<T>(kind: Reads<T>, show: (id: T, more: More) => ReactNode): Show {
  return (given, more) => {
    const id = kind.safeParse(given)
    return id.success ? show(id.data, more) : null
  }
}

/** As in `/me/memory?post=…`. */
function whatToPutIn(asked: URLSearchParams): CanBePutIn | null {
  for (const [kind, Id] of [
    ['post', PostId],
    ['turn', TurnId],
    ['letter', LetterId],
  ] as const) {
    const id = Id.safeParse(asked.get(kind))
    if (id.success) return { kind, id: id.data }
  }
  return null
}

function OneOf({ pathname, asked }: { pathname: string; asked: URLSearchParams }) {
  const [, place = '', id = '', then, which] = pathname.split('/')
  const circleIds = asked.getAll('in').flatMap((given) => CircleId.safeParse(given).data ?? [])
  return (
    ONE.get(place)?.(id, {
      then,
      which,
      isNew: asked.has('added'),
      repliedIn: asked.get('replied'),
      circleIds,
      from: asked.get('from'),
    }) ?? <NothingHere />
  )
}
