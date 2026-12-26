import type { Change, RequestInput } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { Passkeys } from './passkeys'

export type Proof = RequestInput<'startPasskey'>['proof']
/** `no_passkey`: the phone gave none, or they said no when it asked. */
export type Answer<T> = Result<T> | { ok: false; error: 'no_passkey' }
export const NO_PASSKEY = { ok: false, error: 'no_passkey' } as const

/** What shows afresh that it is them: the password they typed, or with null the passkey that the phone asks for. */
export async function prove(
  { call, passkeys }: { call: Call; passkeys: Passkeys },
  change: Change,
  password: string | null,
): Promise<Answer<Proof>> {
  if (password !== null) return { ok: true, data: { password } }
  const started = await call('startProof', { for: change })
  if (!started.ok) return started
  const passkey = await passkeys.use(started.data.options).catch(() => null)
  return passkey ? { ok: true, data: { passkey } } : NO_PASSKEY
}
