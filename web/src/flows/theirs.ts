import { contract } from '@anvaya/shared'
import type { Endpoint, EndpointName } from '@anvaya/shared'
import type { Call } from '../api/client'
import type { Joining } from '../changes/true-page'
import type { Flow } from './held'
import type { WhoIsHere } from './who-is-here'

/** What a page opens and closes. */
export type Screen<S> = Flow<S> & { open?: () => Promise<void>; close?: () => void; kept?: Joining }

interface TheirsNeeds<F> {
  call: Call
  here: Pick<WhoIsHere, 'now' | 'watch' | 'settled' | 'meet'>
  make: (call: Call) => F
}

const isSending = (name: EndpointName) => (contract[name] as Endpoint).method !== 'GET'

type Does = (...given: unknown[]) => unknown
/** All that it has, done by whatever there is at that moment. */
function passOn<T extends object>(first: T, current: () => T): T {
  const all = Object.entries(first).map(([name, value]: [string, unknown]) => {
    const now = () => current()[name as keyof T]
    if (typeof value === 'function') return [name, (...given: unknown[]) => (now() as Does)(...given)] as const
    return [name, typeof value === 'object' && value !== null ? passOn(value, now as () => object) : value] as const
  })
  return Object.fromEntries(all) as T
}

/**
 * What somebody began to say belongs to them alone. When somebody else is here, their page begins anew, before anything
 * is shown: what was typed, chosen or recorded is gone, and nothing of it can be sent any more, whoever asks for it.
 */
export function theirsAlone<S, F extends Screen<S>>({ call, here, make }: TheirsNeeds<F>): F & Flow<S> {
  const watching = new Map<() => void, () => void>()
  let turn = here.now()
  let isOpen = false
  let flow = begin()

  function begin(): F {
    const mine = turn
    return make(async (name, input) => {
      while (isSending(name) && here.settled()) await here.settled()
      if (here.now() !== mine) return { ok: false, error: 'sign_in_required' }
      return call(name, input)
    })
  }

  function current(): F {
    if (here.now() === turn) return flow
    turn = here.now()
    const before = flow
    flow = begin()
    // Only now, or closing it would show it once more.
    before.close?.()
    for (const [changed, leave] of watching) {
      leave()
      watching.set(changed, flow.watch(changed))
    }
    if (isOpen) void flow.open?.()
    return flow
  }

  const theirs = passOn(flow, current)
  return {
    ...theirs,
    watch(changed) {
      here.meet()
      const look = () => {
        changed()
      }
      watching.set(look, current().watch(look))
      const leave = here.watch(() => {
        current()
        changed()
      })
      return () => {
        leave()
        watching.get(look)?.()
        watching.delete(look)
      }
    },
    ...(flow.open && {
      open() {
        isOpen = true
        return current().open?.() ?? Promise.resolve()
      },
    }),
    ...(flow.close && {
      close() {
        isOpen = false
        current().close?.()
      },
    }),
  }
}
