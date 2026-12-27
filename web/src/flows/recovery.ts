import type { Call } from '../api/client'
import { withNewPasskey } from './entering'
import { hold } from './held'
import type { Flow } from './held'
import type { Refused } from './page'
import type { Passkeys } from './passkeys'

/** `no_passkey`: the phone made none, or they said no when it asked. The code still works. */
export type RecoveryTrouble =
  | 'wrong'
  /** An answer got lost, so the code may be used up, and the passkey on this phone may open the account already. */
  | 'maybe_back'
  | 'no_passkey'
  | 'too_many_tries'
  | 'offline'
  | 'failed'

export type RecoveryState =
  /**
   * While `canPasskey` is false, say that the code doesn't work on this phone, and ask for nothing. Before `isKnown`, show
   * neither, or what was there makes room for the other.
   */
  | { show: 'form'; canPasskey: boolean; isKnown: boolean; sending: boolean; trouble: RecoveryTrouble | null }
  /** The code they used is gone. This is the next one, and it is shown only now. */
  | { show: 'recovery_code'; code: string }
  | { show: 'signed_in' }

export interface RecoveryFlow extends Flow<RecoveryState> {
  open: () => Promise<void>
  /** Say before that every other phone is signed out. */
  use: (code: string) => Promise<void>
  writtenDown: () => void
}

const TROUBLE: Partial<Record<Refused | 'no_passkey', RecoveryTrouble>> = {
  wrong_credentials: 'wrong',
  // Far too long, for one.
  invalid_request: 'wrong',
  too_many_tries: 'too_many_tries',
  offline: 'offline',
  no_passkey: 'no_passkey',
}

function whyNot(error: Refused | 'no_passkey', wasLost: boolean): RecoveryTrouble {
  const trouble = TROUBLE[error] ?? 'failed'
  return wasLost && (trouble === 'offline' || trouble === 'wrong') ? 'maybe_back' : trouble
}

const LONG_ENOUGH_MS = 2000
/** This is their last way in. So when the phone can't say it, or not soon, they may try. */
async function possibleSoon({ possible }: Passkeys): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const longEnough = new Promise<boolean>((done) => {
    timer = setTimeout(() => {
      done(true)
    }, LONG_ENOUGH_MS)
  })
  const said = (async () => possible())().catch(() => true)
  const is = await Promise.race([said, longEnough])
  clearTimeout(timer)
  return is
}

/** For somebody who has lost every other way in, but not the code on paper. */
export function createRecovery(call: Call, passkeys: Passkeys): RecoveryFlow {
  const state = hold<RecoveryState>({ show: 'form', canPasskey: true, isKnown: false, sending: false, trouble: null })
  const change = (more: Partial<Extract<RecoveryState, { show: 'form' }>>) => {
    const before = state.now()
    if (before.show === 'form') state.set({ ...before, ...more })
  }
  /** The code whose answer got lost. */
  let lost: string | null = null
  return {
    now: state.now,
    watch: state.watch,
    async open() {
      change({ canPasskey: await possibleSoon(passkeys), isKnown: true })
    },
    async use(typed) {
      const before = state.now()
      if (before.show !== 'form' || before.sending || !before.canPasskey) return
      const code = typed.trim()
      change({ sending: code !== '', trouble: code === '' ? 'wrong' : null })
      if (code === '') return
      const back = await withNewPasskey(
        passkeys,
        () => call('startRecovery', { code }),
        async (made) => {
          const done = await call('finishRecovery', { code, ...made })
          if (!done.ok && done.error === 'offline') lost = code
          return done
        },
      )
      if (back.ok) state.set({ show: 'recovery_code', code: back.data.recoveryCode })
      else change({ sending: false, trouble: whyNot(back.error, lost === code) })
    },
    writtenDown() {
      if (state.now().show === 'recovery_code') state.set({ show: 'signed_in' })
    },
  }
}
