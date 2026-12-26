import type { Result } from '../api/client'
import type { Refused } from './page'

interface Needs<Trouble> {
  /** All that it depends on. Null while there is nothing to send. */
  chosen: () => readonly unknown[] | null
  isSending: () => boolean
  send: () => Promise<void>
  change: (more: { sending?: boolean; trouble?: Trouble | null }) => void
  troubleOf: (error: Refused) => Trouble
}

type Chosen = readonly unknown[] | null
const isSame = (one: Chosen, other: Chosen) =>
  one !== null && one.length === other?.length && one.every((part, at) => part === other[at])

/**
 * What goes is what was there when they pressed "send". So while `sending`, a flow changes nothing of it, and when
 * something was chosen since, they press "send" once more.
 */
export function createAsChosen<Trouble>({ chosen, isSending, send, change, troubleOf }: Needs<Trouble>) {
  let pressed: Chosen = null

  async function goOn(was: Chosen): Promise<void> {
    if (isSame(was, chosen())) await send()
    else change({ trouble: null })
  }

  return {
    /** With every press on "send". */
    press() {
      pressed = chosen()
    },
    isAsPressed: () => isSame(pressed, chosen()),
    /** Sends it after a word of theirs, such as their yes to the check. Null when there was nothing to say. */
    async after(word: () => Promise<Result<unknown> | null>): Promise<void> {
      if (isSending()) return
      const was = chosen()
      change({ sending: true })
      const said = await word()
      change({ sending: false })
      if (said?.ok) await goOn(was)
      else if (said) change({ trouble: troubleOf(said.error) })
    },
    signedIn: () => goOn(pressed),
  }
}
