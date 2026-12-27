import { ChildId, CircleId, LetterId, MemoryId, PostId, ThreadId, TurnId } from '@anvaya/shared'
import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { isAnybodys, useChildsPhone, useWhoIsHere } from '../../web/src/flows'
import { useAddress } from '../../web-grey/src/router'
import { useLanguage } from './copy'
import { useWasOpened } from './parts/beside'
import { NothingHere } from './parts/nothing-here'
import { AdminScreen } from './screens/admin'
import { AloudScreen } from './screens/aloud'
import { AnswerScreen } from './screens/answer'
import { AskScreen } from './screens/ask'
import { BlockingScreen } from './screens/blocking'
import { CareScreen } from './screens/care'
import { ChildViewScreen } from './screens/child-view'
import { ChildScreen } from './screens/child'
import { ChildrenScreen } from './screens/children'
import { CircleScreen } from './screens/circle'
import { CloseAccountScreen } from './screens/close-account'
import { ComeBackScreen } from './screens/come-back'
import { ForTheShelfScreen } from './screens/for-the-shelf'
import { DeleteCircleScreen } from './screens/delete-circle'
import { DeletedCirclesScreen } from './screens/deleted-circles'
import { GatheringScreen } from './screens/gathering'
import { CirclesScreen } from './screens/circles'
import { HomeScreen } from './screens/home'
import { InviteScreen } from './screens/invite'
import { JoinScreen } from './screens/join'
import { LettersScreen } from './screens/letters'
import { MeScreen } from './screens/me'
import { MyTagScreen } from './screens/my-tag'
import { MyVoiceScreen } from './screens/my-voice'
import { NewMemoryScreen } from './screens/new-memory'
import { NewPasswordScreen } from './screens/new-password'
import { OurWordsScreen } from './screens/our-words'
import { PostScreen } from './screens/post'
import { ReportScreen } from './screens/report'
import { ReportsScreen } from './screens/reports'
import { SayToScreen } from './screens/say-to'
import { SideScreen } from './screens/side'
import { SignUpScreen } from './screens/sign-up'
import { TakenOutScreen } from './screens/taken-out'
import { TellScreen } from './screens/tell'
import { ThingScreen } from './screens/thing'
import { TimelineScreen } from './screens/timeline'
import { WaysInScreen } from './screens/ways-in'

const PLACES = new Map<string, ReactNode>([
  ['/', <HomeScreen key="/" />],
  ['/circles', <CirclesScreen key="/circles" />],
  ['/me', <MeScreen key="/me" />],
  ['/me/close', <CloseAccountScreen key="/me/close" />],
  ['/me/memory', <NewMemoryScreen key="/me/memory" />],
  ['/me/voice', <MyVoiceScreen key="/me/voice" />],
  ['/letters', <LettersScreen key="/letters" />],
  ['/me/ways-in', <WaysInScreen key="/me/ways-in" />],
  ['/me/reports', <ReportsScreen key="/me/reports" />],
  ['/me/taken-out', <TakenOutScreen key="/me/taken-out" />],
  ['/me/blocked', <BlockingScreen key="/me/blocked" />],
  ['/me/deleted-circles', <DeletedCirclesScreen key="/me/deleted-circles" />],
  ['/admin', <AdminScreen key="/admin" />],
  ['/answer', <AnswerScreen key="/answer" />],
  ['/come-back', <ComeBackScreen key="/come-back" />],
  ['/join', <JoinScreen key="/join" />],
  ['/reset-password', <NewPasswordScreen key="/reset-password" />],
  ['/sign-up', <SignUpScreen key="/sign-up" />],
])

const OF_A_CIRCLE = new Map<string | undefined, typeof InviteScreen>([
  ['invite', InviteScreen],
  ['aloud', AloudScreen],
  ['words', OurWordsScreen],
  ['who', MyTagScreen],
  ['care', CareScreen],
  ['delete', DeleteCircleScreen],
])

export function App() {
  const [{ isReady }] = useLanguage()
  const isAChilds = useChildsPhone()
  // Or English is there for a moment, before the words of another language.
  if (!isReady) return null
  return isAChilds ? <ChildViewScreen /> : <TheirPlace />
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
  const list = useWasOpened(pathname)
  if (list !== null) {
    const opened = list === pathname ? null : { from: list, it: <OneOf pathname={pathname} asked={searchParams} /> }
    return <List path={list} opened={opened} />
  }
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
  if (pathname === '/children') return <ChildrenScreen key={address} from={given('circle')} />
  if (pathname === '/post') {
    const from = { circleId: given('circle'), childId: given('child'), personId: given('person') }
    return <PostScreen key={address} {...from} onlyMe={given('only') === 'me'} />
  }
  if (pathname === '/report') return <ReportScreen key={address} asked={searchParams} />
  return <OneOf pathname={pathname} asked={searchParams} />
}

type Opened = NonNullable<Parameters<typeof TimelineScreen>[0]['opened']>

/** A timeline, by itself or with something that was opened from it. It stays the same page, so nothing is lost. */
function List({ path, opened }: { path: string; opened: Opened | null }) {
  const [, , id] = path.split('/')
  const circle = CircleId.safeParse(id)
  if (!circle.success) return path === '/me/timeline' ? <TimelineScreen opened={opened} /> : <NothingHere />
  return <CircleScreen key={path} circleId={circle.data} opened={opened} />
}

interface More {
  /** What follows in the address, as in `/children/:id/:then/:which`. */
  then: string | undefined
  which: string | undefined
  isNew: boolean
  /** `?in=`, where the page they come from shows it. */
  circleIds: CircleId[]
}
type Show = (id: string, more: More) => ReactNode

/** Pages of one thing, by the first word of their address. */
const ONE = new Map<string, Show>([
  [
    'circles',
    withId(CircleId, (id, { then }) => {
      const Screen = OF_A_CIRCLE.get(then)
      return Screen ? <Screen key={id} circleId={id} /> : <CircleScreen key={id} circleId={id} opened={null} />
    }),
  ],
  [
    'threads',
    withId(ThreadId, (id, { then, isNew }) => {
      if (then === 'tell') return <TellScreen key={id} threadId={id} />
      if (then === 'side') return <SideScreen key={id} threadId={id} />
      if (then === 'say') return <SayToScreen key={id} threadId={id} />
      return <GatheringScreen key={id} threadId={id} isNew={isNew} />
    }),
  ],
  [
    'posts',
    withId(PostId, (id, { circleIds }) => <ThingScreen key={id} which={{ kind: 'post', id }} circleIds={circleIds} />),
  ],
  ['letters', withId(LetterId, (id) => <ThingScreen key={id} which={{ kind: 'letter', id }} />)],
  [
    'memories',
    withId(MemoryId, (id, { circleIds }) => (
      <ThingScreen key={id} which={{ kind: 'memory', id }} circleIds={circleIds} />
    )),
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

function OneOf({ pathname, asked }: { pathname: string; asked: URLSearchParams }) {
  const [, place = '', id = '', then, which] = pathname.split('/')
  const circleIds = asked.getAll('in').flatMap((given) => CircleId.safeParse(given).data ?? [])
  return ONE.get(place)?.(id, { then, which, isNew: asked.has('added'), circleIds }) ?? <NothingHere />
}
