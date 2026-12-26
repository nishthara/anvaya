import { closedForAdmins } from '../../access/decided'
import type { DatabasePort, SecondLookPort } from '../../integrations/ports'
import { waitsForAdmin } from './closing'
import { NotCleanedYet } from './looking'
import type { Looking } from './looking'
import type { How } from './looks'
import { whoReportedWords } from './reported'
import type { Verdict } from './rules'
import { readThing } from './things'
import type { SharedFile, Thing, Which } from './things'

export interface RoundsNeeds {
  db: DatabasePort
  secondLook?: SecondLookPort | null
  /** Makes the copies of files that have just arrived. */
  cleanFiles: () => Promise<void>
}

/** Cleaning mostly takes a moment. After these the look rests, and the next try is a minute away or more. */
const LOOKS_AGAIN_AFTER_MS = [250, 500, 1000, 2000, 4000]

interface Round {
  seen: Verdict
  /** The first look isn't sure, or somebody reported words that it finds fine. */
  isWorthAnother: boolean
}

/**
 * One round over all that is in a thing. The first is short, because somebody may wait for it. In the second, dearer
 * models look at what is left, and what the first found isn't paid again.
 */
export function createRounds({ db, secondLook, cleanFiles }: RoundsNeeds, looking: Looking) {
  return async (thing: Thing, content: string, isSecond: boolean): Promise<Round> => {
    const reported = secondLook ? await whoReportedWords(db, thing, content) : null
    const how: How = !isSecond ? 'once' : reported ? 'reported' : 'doubts'
    const payer = isSecond && reported ? reported.by : thing.payer
    const lookAt = (files: Thing['files']) => looking.at({ ...thing, payer, files }, how)
    const seen = await lookAt(thing.files).catch(async (error: unknown) => {
      if (!(error instanceof NotCleanedYet)) throw error
      await cleanFiles()
      return lookAt(await filesOnceClean(db, thing))
    })
    const isInDoubt = Boolean(secondLook) && !isSecond && isForOthers(seen, reported !== null)
    // There a second look can't open anything any more, or not before an admin has answered about a child.
    const isForAdmin = async () =>
      (await closedForAdmins(db, thing.id)) !== null || (await waitsForAdmin(db, thing, content))
    return { seen, isWorthAnother: isInDoubt && !(await isForAdmin()) }
  }
}

/** Another request may be cleaning them right now, and then there was nothing left for us to clean. */
async function filesOnceClean(db: DatabasePort, which: Which): Promise<SharedFile[]> {
  const read = async () => (await readThing(db, which))?.files ?? []
  let files = await read()
  for (const ms of LOOKS_AGAIN_AFTER_MS) {
    if (files.every(({ status }) => status !== 'waiting')) break
    await new Promise((resolve) => setTimeout(resolve, ms))
    files = await read()
  }
  return files
}

/** A doubt without a category is about a child, and that goes to no other model. */
export const isForOthers = ({ verdict, about }: Verdict, isReported: boolean) =>
  verdict === 'fine' ? isReported : verdict === 'unsure' && about !== null
