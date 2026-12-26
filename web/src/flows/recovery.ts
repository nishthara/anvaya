import type { Call } from '../api/client'
import { withNewPasskey } from './entering'
import { hold } from './held'
import type { Flow } from './held'
import type { Refused } from './page'
import type { Passkeys } from './passkeys'

/** `no_passkey`: the phone made none, or they said no when it asked. The code still works. */
export type RecoveryTrouble = 'wrong' | 'no_passkey' | 'too_many_tries' | 'offline' | 'failed'

export type RecoveryState =
  /** While `canPasskey` is false, say that the code doesn't work on this phone, and ask for nothing. */
  | { show: 'form'; canPasskey: boolean; sending: boolean; trouble: RecoveryTrouble | null }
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

/** For somebody who has lost every other way in, but not the code on paper. */
export function createRecovery(call: Call, passkeys: Passkeys): RecoveryFlow {
  const state = hold<RecoveryState>({ show: 'form', canPasskey: true, sending: false, trouble: null })
  const change = (more: Partial<Extract<RecoveryState, { show: 'form' }>>) => {
    const before = state.now()
    if (before.show === 'form') state.set({ ...before, ...more })
  }
  return {
    now: state.now,
    watch: state.watch,
    async open() {
      change({ canPasskey: await passkeys.possible() })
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
        (made) => call('finishRecovery', { code, ...made }),
      )
      if (back.ok) state.set({ show: 'recovery_code', code: back.data.recoveryCode })
      else change({ sending: false, trouble: TROUBLE[back.error] ?? 'failed' })
    },
    writtenDown() {
      if (state.now().show === 'recovery_code') state.set({ show: 'signed_in' })
    },
  }
}
