/** A little less than Supabase allows. */
const [MOST_SAVED, EVERY_MS] = [20, 2100]

/**
 * One after the other. It begins with none saved, because setting up has just used them all, and saves some while nobody
 * asks. So nobody waits longer than they have to.
 */
export function createPace(now = () => performance.now()): () => Promise<void> {
  /** When the next would be let through, if nothing were saved. */
  let next = now() + EVERY_MS
  return async () => {
    const at = Math.max(next, now() - MOST_SAVED * EVERY_MS)
    next = at + EVERY_MS
    const wait = at - now()
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  }
}

/** Whether we will ask Supabase about a password for it. A new account is only made there. */
export function hasPasswordChecked(path: string, body: string | null): boolean {
  if (!body?.includes('"password"')) return false
  return path.endsWith('/sessions') || 'proof' in (JSON.parse(body) as object)
}
