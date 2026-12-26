import type { PersonId, SafetyReason } from '@anvaya/shared'
import { signedWith } from '../../access/secret-token'
import { AiFailed, STILL_LISTENING } from '../../integrations/ports'
import type {
  CopiesPort,
  DatabasePort,
  FilesPort,
  Part,
  SafetyPort,
  SecondLookPort,
  TemporaryPicture,
} from '../../integrations/ports'
import { createClosedFiles } from './closed-files'
import { createLengths } from './lengths'
import type { MostSeconds } from './lengths'
import { createLooks } from './looks'
import type { Begun, How } from './looks'
import { createSafetyMoney, FOR_REPORTED, isTooLong, longestMinutes } from './money'
import type { SafetyLimits } from './money'
import { CANT_BE_OPENED, FOUND_BEFORE, verdictOf } from './rules'
import type { Verdict } from './rules'
import { askOnce, lookAgain } from './second-look'
import { copyOf, fileAt, MOST_AT_ONCE, withoutPrint } from './things'
import type { SharedFile, Thing, Which } from './things'

export interface LookingNeeds extends SafetyLimits, MostSeconds {
  db: DatabasePort
  files: Pick<FilesPort, 'read'>
  safety: SafetyPort
  /** Dearer models, for what that isn't sure of. Without them, a doubt stays closed. */
  secondLook?: SecondLookPort | null
  copies: CopiesPort
  linkSecret: string
  /**
   * What AI writes down of a turn anyway, because its author said yes to that. `text` is null while it is still coming.
   * Null when nobody writes it down, so that we have to listen ourselves.
   */
  writtenDown: (turnId: string) => Promise<{ text: string | null } | null>
  /** How long a voice lasts, that came before anybody counted that. Null when nobody can. */
  countSeconds: (voice: SharedFile) => Promise<number | null>
}

/** Somebody else is just writing down what is said. */
export class NotWrittenYet extends Error {
  override readonly name = 'NotWrittenYet'
}

/** It is longer than we allow, or checking it would take more than one person's share of a day. */
export class TooLongToShare extends Error {
  override readonly name = 'TooLongToShare'
}

/** We are still making the copy that others may see. */
export class NotCleanedYet extends Error {
  override readonly name = 'NotCleanedYet'
}

/** What everything in one thing has in common. */
interface Asked {
  payer: string | null
  how: How
}

const FINE: Verdict = { verdict: 'fine', about: null, help: false, sure: 0, intimate: 0, reasons: [] }
/** A bigger file is known by its place, because reading all of it would take a Worker's whole memory. */
const READ_UP_TO_BYTES = 12_000_000
/** The same file can be sent as either. */
const SAME_AS: Partial<Record<SharedFile['kind'], string>> = { page: 'picture', voice_sample: 'voice' }
/** How long a film lasts at least, most of the time. */
const FILM_BYTES_A_MINUTE = 8_000_000

/** Looks at each part of a thing, and pays for each only once. Stops at the first that isn't fine. */
export function createLooking(needs: LookingNeeds) {
  const { db, files, safety, secondLook, copies, linkSecret } = needs
  const looks = createLooks(db, Boolean(secondLook))
  const closed = createClosedFiles(db)
  const money = createSafetyMoney(db, needs)
  const { prices } = safety
  const most = longestMinutes(needs, prices)
  const lengths = createLengths(needs, most)

  async function lookAt({ payer, how }: Asked, part: Part, { said, note }: Begun): Promise<Verdict> {
    const isForWords = part.kind === 'words'
    const pay = <T>(paise: number, work: () => Promise<T>) => money.pay(payer, { paise, isForWords }, work)
    const price = isForWords ? prices.lookAtWords : prices.lookAtPicture
    const chances = said.chances ?? (await pay(price, () => safety.look(part)))
    const first = verdictOf(chances, payer === FOR_REPORTED)
    // Whether there are orders in it has to be a number, or it would come back as null, which counts as none.
    if (!said.chances) await note({ chances: { ...chances, orders: chances.orders <= 1 ? chances.orders : 1 } })
    if (how === 'once' || !secondLook) return first
    const isReported = how === 'reported'
    return lookAgain(askOnce(secondLook, said, isReported, note, pay), part, chances, isReported)
  }

  /** Keeps it, so that its copies are found. */
  async function printOf({ path, kind, bytes }: SharedFile): Promise<string> {
    const what = bytes > READ_UP_TO_BYTES ? path : hexOf(await digestOf(await files.read(path)))
    const print = await signedWith(linkSecret, `safety/${SAME_AS[kind] ?? kind}/${what}`)
    await db.query('update media set print = $2 where path = $1 and print is distinct from $2', [path, print])
    return print
  }

  /**
   * What we counted ourselves is what a voice costs, whatever the service says. Nobody knows how long a film lasts
   * before it was heard. So all that is left of the day is set aside for it, up to the longest, and the rest comes back.
   */
  async function costOf(payer: string | null, { kind, seconds, bytes }: SharedFile): Promise<number> {
    const minutes = Math.ceil(kind === 'video' ? bytes / FILM_BYTES_A_MINUTE : (seconds ?? 0) / 60) || 1
    const paise = kind === 'video' ? await money.left(payer) : 0
    return Math.min(most * prices.listenPerMinute, Math.max(paise, minutes * prices.listenPerMinute))
  }

  async function listen(payer: string | null, file: SharedFile, print: string, begun: Begun): Promise<string> {
    const { jobId } = begun
    const paise = jobId === null ? await costOf(payer, file) : begun.paidToday
    const work = () => safety.listen(file, { jobId, started: (id) => looks.noteListening(print, id, paise ?? 0) })
    try {
      const { text, seconds } = await (jobId === null && paise !== null
        ? money.pay(payer, { paise, isForWords: false }, work)
        : work())
      await looks.noteHeard(print, text)
      const cost = Math.ceil((seconds * prices.listenPerMinute) / 60)
      if (file.kind === 'video' && paise !== null) await money.correct(payer, cost - paise)
      return text
    } catch (error) {
      if (!(error instanceof AiFailed && error.name === STILL_LISTENING)) await looks.noteListening(print, null, 0)
      throw error
    }
  }

  async function hear(asked: Asked, file: SharedFile, print: string, begun: Begun): Promise<Verdict> {
    const text = begun.heard ?? (await listen(asked.payer, file, print, begun))
    return text.trim() === '' ? FINE : lookAt(asked, { kind: 'words', text }, begun)
  }

  /**
   * What is known of it already comes first, whatever an earlier look said. What only others
   * reported makes no child case: whoever shares a copy of that may know nothing of it.
   */
  async function lookAtFile(asked: Asked, file: SharedFile, thing: Which & { author: PersonId | null }) {
    if (file.status !== 'ready') return lookInto(asked, file, '')
    const print = await printOf(file)
    const known = await closed.find(print)
    if (known?.isClosed) return known.isFound ? noteFound(file, thing.id, FOUND_BEFORE) : CANT_BE_OPENED
    if (!known) return noteFound(file, thing.id, await lookInto(asked, file, print))
    if (!known.isSuspected) return FINE
    if (await closed.isReportedHere([file.path], thing)) return CANT_BE_OPENED
    return lookStrictly(file, print, thing.id)
  }

  /** What may show a child goes to no other model. */
  async function lookStrictly(file: SharedFile, print: string, becauseOf: string): Promise<Verdict> {
    const seen = await noteFound(
      file,
      becauseOf,
      await lookInto({ payer: FOR_REPORTED, how: 'once' }, file, `${print}/strict`),
    )
    if (seen.verdict === 'fine') await closed.setSuspected(print, 'suspected')
    return seen
  }

  async function noteFound(file: SharedFile, becauseOf: string, seen: Verdict): Promise<Verdict> {
    if (seen.about === 'child_sexual') await closed.found(file.path, becauseOf)
    return seen
  }

  async function lookInto(asked: Asked, found: SharedFile, print: string): Promise<Verdict> {
    if (found.status === 'waiting') throw new NotCleanedYet()
    const file = isVoice(found) ? { ...found, seconds: found.seconds ?? (await needs.countSeconds(found)) } : found
    // What nobody could count is never paid for by guessing.
    if (file.status === 'refused' || (isVoice(file) && file.seconds === null)) return CANT_BE_OPENED
    if (isVoice(file) && isTooLong(file.seconds, most)) throw new TooLongToShare()
    const seePicture = (picture: TemporaryPicture | null, begun: Begun) =>
      picture ? lookAt(asked, { kind: 'picture', picture }, begun) : Promise.resolve(CANT_BE_OPENED)
    return looks.once(print, asked.how, async (begun) => {
      if (isVoice(file)) return hear(asked, file, print, begun)
      if (file.kind !== 'video') return seePicture(await copies.smaller(file.path), begun)
      // Its pictures come first, so whoever goes on with the sound has found those fine.
      if (begun.jobId !== null || begun.heard !== null) return hear(asked, file, print, begun)
      const stills = await copies.stills(file.path, most * 60)
      if (!stills || stills.length === 0) return CANT_BE_OPENED
      // Each by itself, so that none is paid again when the money ends before the sound.
      return untilNotFine([
        ...stills.map((still) => async () => {
          const ofStill = await signedWith(linkSecret, `safety/still/${hexOf(await digestOf(still.bytes))}`)
          const its = asked.payer === FOR_REPORTED ? `${ofStill}/strict` : ofStill
          return looks.once(its, asked.how, (before) => seePicture(still, before))
        }),
        () => hear(asked, file, print, begun),
      ])
    })
  }

  async function lookAtWords(asked: Asked, text: string): Promise<Verdict> {
    const print = await signedWith(linkSecret, `safety/words/${text}`)
    return looks.once(print, asked.how, (begun) => lookAt(asked, { kind: 'words', text }, begun))
  }

  /** With a yes to AI, a story is written down once: for this, and for all that is made of it. */
  async function lookAtTurn(asked: Asked, turn: Thing): Promise<Verdict> {
    const { id, files } = turn
    const written = files.length > 0 ? await needs.writtenDown(id) : null
    if (written?.text === null) throw new NotWrittenYet()
    if (written?.text?.trim()) return lookAtWords(asked, written.text)
    return untilNotFine(files.map((file) => () => lookAtFile(asked, file, turn)))
  }

  return {
    lengths,
    /** Null when there is no such file any more. */
    async printAt(path: string): Promise<string | null> {
      const file = await fileAt(db, path)
      return file && printOf(file)
    },
    /** What came before its fingerprint was kept, and is as big. False when there may be more. */
    async findCopies(print: string): Promise<boolean> {
      const others = await withoutPrint(db, print)
      const read = await Promise.allSettled(others.map(printOf))
      return others.length < MOST_AT_ONCE && read.every(({ status }) => status === 'fulfilled')
    },
    /** At a file that somebody reported as sexual with a child. Paid once, however many share it. Null when nobody does. */
    async strictly(print: string, becauseOf: string): Promise<Verdict['verdict'] | 'no answer' | null> {
      const file = await copyOf(db, print)
      if (!file) return null
      return lookStrictly(file, print, becauseOf).then(
        ({ verdict }) => verdict,
        () => 'no answer' as const,
      )
    },
    async at(thing: Thing, how: How = 'once'): Promise<Verdict> {
      if (lengths.isLongStory(thing)) throw new TooLongToShare()
      const { kind, author, payer, words, files: shared } = thing
      const asked = { payer: payer ?? author, how: secondLook ? how : 'once' } as const
      return untilNotFine([
        ...words.map((text) => () => lookAtWords(asked, text)),
        ...(kind === 'turn'
          ? [() => lookAtTurn(asked, thing)]
          : shared.map((file) => () => lookAtFile(asked, file, thing))),
      ])
    },
  }
}

const isVoice = ({ kind }: SharedFile) => kind === 'voice' || kind === 'voice_sample'

async function untilNotFine(looks: (() => Promise<Verdict>)[]): Promise<Verdict> {
  let [help, intimate] = [false, 0]
  const reasons = new Set<SafetyReason>()
  for (const look of looks) {
    const seen = await look()
    help ||= seen.help
    intimate = Math.max(intimate, seen.intimate)
    if (seen.verdict !== 'fine') return { ...seen, help, intimate }
    for (const reason of seen.reasons) reasons.add(reason)
  }
  return { ...FINE, help, intimate, reasons: [...reasons] }
}

const digestOf = async (content: ReadableStream | ArrayBuffer) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', await new Response(content).arrayBuffer()))
const hexOf = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export type Looking = ReturnType<typeof createLooking>
