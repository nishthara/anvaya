import type { Output, TurnId } from '@anvaya/shared'
import type { Call } from '../api/client'
import { hold, madeOf } from './held'
import { createPage, troubleWith } from './page'
import type { KeptPage, PageState, PageTrouble } from './page'

type Scenes = Output<'seeShow'>['scenes']
/** Who is looking: whoever asked for the story, whoever told it, or anybody else who may hear it. */
export type Watching = 'asker' | 'teller' | 'other'

export interface ShowPage {
  /** `none`: say nothing about one. Before `shown`, nobody but whoever asked can tell that there is any. */
  is: 'none' | 'to_look_at' | 'shown' | 'off'
  /** All of them for whoever chooses, with those they keep. */
  scenes: Scenes
  /** What stands beside the story while it plays. Say that AI made it. Empty unless it is `shown`. */
  playing: Scenes
  mayChoose: boolean
  /** At least one scene is kept. */
  mayApprove: boolean
  /** Whoever told the story can end it for good. */
  mayEnd: boolean
  isBusy: boolean
  trouble: PageTrouble | null
}

export interface ShowFlow extends KeptPage<ShowPage> {
  /** Takes a scene out, or puts it back. Nobody else sees that before `approve`. */
  turn: (position: number) => void
  approve: () => Promise<boolean>
  /** Whoever asked can show it again. For whoever told the story it is for good, so ask before. */
  turnOff: () => Promise<boolean>
}

const IS = { not_offered: 'none', waiting: 'none', preview: 'to_look_at', approved: 'shown', off: 'off' } as const
const LOOK_AGAIN_MS = 10_000

/** A show that whoever told the story turned off comes without its scenes. */
const isOf = ({ status, scenes }: Output<'seeShow'>): ShowPage['is'] => (scenes.length === 0 ? 'none' : IS[status])

export function createShow({ call, turnId, as }: { call: Call; turnId: TurnId; as: Watching }): ShowFlow {
  /** What they changed and haven't said yes to, by position. */
  const turned = hold<ReadonlySet<number>>(new Set())
  const did = hold<Pick<ShowPage, 'isBusy' | 'trouble'>>({ isBusy: false, trouble: null })
  const page = createPage(() => call('seeShow', { turnId }), LOOK_AGAIN_MS)

  const state = madeOf([page, turned, did], (): PageState<ShowPage> => {
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    const is = isOf(seen.data)
    const scenes = seen.data.scenes.map((scene, n) => ({
      ...scene,
      kept: turned.now().has(n) ? !scene.kept : scene.kept,
    }))
    const data = {
      ...{ is, scenes, ...did.now() },
      playing: is === 'shown' ? seen.data.scenes.filter(({ kept }) => kept) : [],
      mayChoose: as === 'asker' && is !== 'none',
      mayApprove: scenes.some(({ kept }) => kept),
      mayEnd: as === 'teller' && is === 'shown',
    }
    return { show: 'ready', data }
  })

  async function direct(status: 'approved' | 'off', keepScenes: number[]): Promise<boolean> {
    if (did.now().isBusy) return false
    did.set({ isBusy: true, trouble: null })
    const done = await call('directShow', { turnId, status, keepScenes })
    if (done.ok) {
      await page.open()
      turned.set(new Set())
    }
    did.set({ isBusy: false, trouble: done.ok ? null : troubleWith(done.error) })
    return done.ok
  }

  /** By position, as the person looking sees them now. */
  function keptNow(): number[] {
    const seen = state.now()
    return seen.show === 'ready' ? seen.data.scenes.flatMap(({ kept }, n) => (kept ? [n] : [])) : []
  }

  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close: page.close, kept: page.kept },
    turn(position) {
      const now = new Set(turned.now())
      if (!now.delete(position)) now.add(position)
      turned.set(now)
    },
    async approve() {
      const seen = state.now()
      if (seen.show !== 'ready' || !seen.data.mayChoose || !seen.data.mayApprove) return false
      return direct('approved', keptNow())
    },
    // Whoever asked finds them as they were when they show them again. The teller sees too few to say which.
    turnOff: () => direct('off', as === 'asker' ? keptNow() : []),
  }
}
