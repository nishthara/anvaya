import { TooManyTries } from '../ports'
import { createService } from './service'
import type { AskSupabase, SupabaseNeeds } from './service'
import { kindToldApart } from './visitors'

export interface Login {
  id: string
  email: string
}

const NOBODY = ['user_not_found']
const TAKEN = ['email_exists', 'user_already_exists']
const PAGE = 1000
/** Removing every login may take this long. The job that empties the testing place gets longer. */
const LONGEST_MS = 8 * 60_000
/** It stops after this many rounds one after the other in which nobody went. */
const ROUNDS_IN_VAIN = 4
const PAUSE_MS = 1000
/** When there were too many requests. It gets longer each time in vain. */
const LONG_PAUSE_MS = 10_000

export function createSupabaseLogins(needs: SupabaseNeeds) {
  const logins = createLogins(createService(needs))
  return { ...logins, kindToldApart: () => kindToldApart((...tried) => logins.check(...tried)) }
}

/** The logins Supabase keeps for us. It only checks passwords, and never writes to anybody. */
export function createLogins(ask: AskSupabase) {
  const at = (loginId: string) => `/admin/users/${encodeURIComponent(loginId)}`
  const remove = async (loginId: string) => {
    await ask('DELETE', at(loginId), undefined, NOBODY)
  }
  /** Only their numbers: whoever was added by hand at Supabase may have no email. */
  const listed = async (page: number): Promise<string[]> => {
    const at = `/admin/users?page=${String(page)}&per_page=${String(PAGE)}`
    const { users } = (await ask('GET', at)) as { users?: unknown }
    if (!Array.isArray(users)) throw new Error('Supabase gave no list of logins')
    return users.map((one: { id?: unknown } | null) => {
      if (typeof one?.id !== 'string') throw new Error('Supabase gave no login')
      return one.id
    })
  }

  return {
    remove,
    /** Null when the email is taken. */
    add: async (email: string, password: string) =>
      loginIn(await ask('POST', '/admin/users', { email, password, email_confirm: true }, TAKEN)),
    /** For someone who has a number of ours already. False when the email is taken. */
    addTo: async (id: string, email: string, password: string) =>
      loginIn(await ask('POST', '/admin/users', { id, email, password, email_confirm: true }, TAKEN)) !== null,
    find: async (loginId: string) => loginIn(await ask('GET', at(loginId), undefined, NOBODY)),
    /** Its list of logins can't be searched by email. This can, and we never use the link it makes. */
    findByEmail: async (email: string) =>
      loginIn(await ask('POST', '/admin/generate_link', { type: 'recovery', email }, NOBODY)),
    /** Null when the email and password don't match. */
    async check(email: string, password: string, address?: string) {
      const wrong = ['invalid_credentials']
      const answer = await ask('POST', '/token?grant_type=password', { email, password }, wrong, address)
      return answer === null ? null : loginIn((answer as { user?: unknown }).user ?? {})
    },
    /** Gives back their email. Null when the login has gone. */
    setPassword: async (loginId: string, password: string) =>
      loginIn(await ask('PUT', at(loginId), { password }, NOBODY))?.email ?? null,
    async count() {
      const all = new Set<string>()
      for (let page = 1; ; page += 1) {
        const before = all.size
        for (const id of await listed(page)) all.add(id)
        if (all.size === before) return all.size
      }
    },
    removeAll: () => removeEach(() => listed(1), remove),
  }
}

/**
 * Goes on when one can't go, and tries that one again after the others. One that stays although Supabase says it is gone
 * is asked about only once, or that would never end. Throws what was wrong last when somebody couldn't go.
 */
async function removeEach(some: () => Promise<string[]>, remove: (id: string) => Promise<void>): Promise<void> {
  const ends = performance.now() + LONGEST_MS
  const [gone, refused] = [new Set<string>(), new Set<string>()]
  let wrong: unknown = new Error('Removing every login took too long')
  const attempt = async (id: string) => {
    if (performance.now() > ends) throw wrong
    try {
      await remove(id)
      gone.add(id)
    } catch (error) {
      if (error instanceof TooManyTries) throw error
      refused.add(id)
      wrong = error
    }
  }
  for (let inVain = 0; inVain < ROUNDS_IN_VAIN;) {
    const before = gone.size
    let pauseMs = PAUSE_MS
    try {
      const ids = (await some()).filter((id) => !gone.has(id))
      if (ids.length === 0) return
      for (const id of ids.toSorted((one, other) => Number(refused.has(one)) - Number(refused.has(other)))) {
        await attempt(id)
      }
    } catch (error) {
      wrong = error
      if (error instanceof TooManyTries) pauseMs = LONG_PAUSE_MS * (inVain + 1)
    }
    inVain = gone.size > before ? 0 : inVain + 1
    if (performance.now() + pauseMs > ends) break
    if (inVain < ROUNDS_IN_VAIN) await new Promise((resolve) => setTimeout(resolve, pauseMs))
  }
  throw wrong
}

function loginIn(answer: unknown): Login | null {
  if (answer === null) return null
  const { id, email } = answer as Partial<Record<keyof Login, unknown>>
  if (typeof id !== 'string' || typeof email !== 'string') throw new Error('Supabase gave no login')
  return { id, email }
}
