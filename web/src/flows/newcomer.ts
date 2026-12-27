import { Email, NewName } from '@anvaya/shared'
import type { Language } from '@anvaya/shared'
import type { Refused } from './page'

/** Somebody new to a circle. Without `callName` they are called by their name. */
export interface Newcomer {
  name: string
  callName: string
  language: Language
}

/** Why nobody was added or invited. What was typed is still there. */
export type NewcomerTrouble =
  | 'name'
  | 'email'
  | 'offline'
  | 'signed_out'
  /** Only somebody who runs the circle can. */
  | 'not_allowed'
  | 'circle_full'
  /** 30 invitations a day. */
  | 'too_many_today'
  | 'failed'

const TROUBLE: Partial<Record<Refused, NewcomerTrouble>> = {
  offline: 'offline',
  sign_in_required: 'signed_out',
  not_found: 'not_allowed',
  circle_full: 'circle_full',
  too_many_tries: 'too_many_today',
}
export const newcomerTrouble = (error: Refused): NewcomerTrouble => TROUBLE[error] ?? 'failed'

/** As the backend takes them. Null when a name can't be one. */
export function readNewcomer({ name: typed, callName, language }: Newcomer): Newcomer | null {
  const name = NewName.safeParse(typed)
  const called = NewName.safeParse(callName.trim() === '' ? typed : callName)
  return name.success && called.success ? { name: name.data, callName: called.data, language } : null
}

/** Undefined when nothing was typed, and null when it can't be one. */
export function readEmail(typed = ''): string | null | undefined {
  if (typed.trim() === '') return undefined
  return Email.safeParse(typed.trim()).data ?? null
}
