import type { ChildHere, Circle, CircleId, Member, PersonId, Profile, Role } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import type { Kept } from './looking'
import { createPage, troubleWith } from './page'
import type { PageState, PageTrouble, Refused } from './page'
import { noSecondTap, restsWhenMoved } from './second-tap'
import type { Resting } from './second-tap'
import { together } from './together'

export type CareTrouble =
  /** A circle always keeps somebody who runs it. Let them choose somebody first, or delete it. */
  | 'nobody_else_runs'
  | 'five_run_it'
  /** Only somebody with an account can run it. */
  | 'not_joined'
  | PageTrouble

type With = 'letRun' | 'stopRunning' | 'takeOut'
/** What was tapped last, and with whom. Nobody is named for `leave`. */
interface What {
  what: With | 'leave'
  personId?: PersonId
}
export type CareDoing =
  { is: 'nothing' } | ({ is: 'working' | 'done' } & What) | ({ is: 'refused'; why: CareTrouble } & What)

export interface CarePerson {
  member: Member
  isMe: boolean
  /** Only for comfort: the backend decides. Ask before each, with the words of `care`. */
  may: ('let_run' | 'stop_running' | 'take_out')[]
  /** The nicknames of children both look after, and who are shown here. Say `care.takeOut.ourChild` for each before. */
  ourChildren: string[]
}

export interface CarePage extends Resting {
  me: Profile
  circle: Circle
  /** Whether they run it. Everybody else can only leave. */
  runsIt: boolean
  /** Nobody else runs it, so they can't leave: say `care.trouble.nobody_else_runs` instead of asking. */
  isOnlyOne: boolean
  people: CarePerson[]
  /** Whether they look after a child, here or elsewhere. Only then say `care.leave.shelf` before they leave. */
  hasChild: boolean
  doing: CareDoing
}
/** `left`: they see nothing of it any more, so lead them home. */
export type CareState = PageState<CarePage> | { show: 'left'; name: string }

export interface CareFlow extends Flow<CareState> {
  open: () => Promise<void>
  close: () => void
  kept: Kept
  leave: () => Promise<void>
  /** Each says whether it worked. */
  takeOut: (personId: PersonId) => Promise<boolean>
  letRun: (personId: PersonId) => Promise<boolean>
  stopRunning: (personId: PersonId) => Promise<boolean>
}

const TROUBLE: Partial<Record<Refused, CareTrouble>> = {
  last_core_member: 'nobody_else_runs',
  core_full: 'five_run_it',
  must_join_first: 'not_joined',
}
const whyNot = (error: Refused): CareTrouble => TROUBLE[error] ?? troubleWith(error)

function mayWith({ role, joined }: Member): CarePerson['may'] {
  if (role === 'core') return ['stop_running', 'take_out']
  return joined ? ['let_run', 'take_out'] : ['take_out']
}

type Seen = Omit<CarePage, 'doing' | 'isResting'>
function pageOf(me: Profile, circle: Circle, children: ChildHere[]): Omit<Seen, 'hasChild'> {
  const run = circle.members.filter(({ role }) => role === 'core')
  const runsIt = run.some(({ id }) => id === me.id)
  const looksAfter = (child: ChildHere, personId: PersonId) => child.parents.some((one) => one.personId === personId)
  const people = circle.members.map((member): CarePerson => {
    const isMe = member.id === me.id
    const ours = isMe ? [] : children.filter((child) => looksAfter(child, me.id) && looksAfter(child, member.id))
    return { member, isMe, may: runsIt && !isMe ? mayWith(member) : [], ourChildren: ours.map(({ name }) => name) }
  })
  return { me, circle, runsIt, isOnlyOne: runsIt && run.length === 1, people }
}

/** "Look after this circle": who is in it, who runs it, and leaving it. */
export function createCare({ call, circleId }: { call: Call; circleId: CircleId }): CareFlow {
  const doing = hold<CareDoing>({ is: 'nothing' })
  const left = hold<string | null>(null)
  const page = createPage(async (): Promise<Result<Seen>> => {
    const all = await together(
      call('seeProfile', {}),
      call('seeCircle', { circleId }),
      call('seeCircleChildren', { circleId }),
      call('seeChildren', {}),
    )
    if (!all.ok) return all
    const [me, circle, children, mine] = all.data
    return { ok: true, data: { ...pageOf(me, circle, children.items), hasChild: mine.items.length > 0 } }
  })
  // Whoever joins or runs it meanwhile gets another button, and what is below it moves.
  const rests = restsWhenMoved(page, ({ people }) => people.map(({ member, may }) => [member.id, ...may].join(' ')))
  const state = madeOf([rests, page, doing, left], (): CareState => {
    const name = left.now()
    if (name !== null) return { show: 'left', name }
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    return { show: 'ready', data: { ...seen.data, doing: doing.now(), isResting: rests.now() } }
  })

  async function does(what: With, personId: PersonId, ask: () => Promise<Result<unknown>>): Promise<boolean> {
    if (doing.now().is === 'working' || rests.now()) return false
    doing.set({ is: 'working', what, personId })
    const done = await ask()
    // At `not_found` they have gone already, or somebody else runs it now.
    if (done.ok || done.error === 'not_found') await page.open()
    // Whoever stood below has moved up under the finger.
    await noSecondTap(what === 'takeOut' && page.now().show === 'ready')
    doing.set(done.ok ? { is: 'done', what, personId } : { is: 'refused', what, personId, why: whyNot(done.error) })
    return done.ok
  }
  const hasRole = (personId: PersonId, role: Role) => () => call('changeMember', { circleId, personId, role })

  return {
    ...{ now: state.now, watch: state.watch, close: page.close, kept: page.kept },
    async open() {
      if (left.now() === null) await page.open()
    },
    async leave() {
      const seen = page.now()
      if (seen.show !== 'ready' || doing.now().is === 'working') return
      const { circle, isOnlyOne } = seen.data
      const refused = (why: CareTrouble) => {
        doing.set({ is: 'refused', what: 'leave', why })
      }
      if (isOnlyOne) {
        refused('nobody_else_runs')
        return
      }
      doing.set({ is: 'working', what: 'leave' })
      // Looking again would say that it is gone.
      page.close()
      const done = await call('leaveCircle', { circleId })
      if (done.ok || done.error === 'not_found') {
        left.set(circle.name)
        return
      }
      refused(whyNot(done.error))
      await page.open()
    },
    takeOut: (personId) => does('takeOut', personId, () => call('removeMember', { circleId, personId })),
    letRun: (personId) => does('letRun', personId, hasRole(personId, 'core')),
    stopRunning: (personId) => does('stopRunning', personId, hasRole(personId, 'member')),
  }
}
