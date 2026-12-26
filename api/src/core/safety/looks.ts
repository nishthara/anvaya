import type { Argument, Chances, DatabasePort, Opinion } from '../../integrations/ports'
import { TODAY } from './money'
import { RULES_VERSION } from './rules'
import type { Verdict } from './rules'

/** `once` by the first look. By the second too, what that isn't sure of (`doubts`), or all of it, because somebody reported it. */
export type How = 'once' | 'doubts' | 'reported'

/** What each model answered so far. */
export interface Said {
  chances?: Chances
  /** Whether the next two knew that somebody had reported it. */
  isReported?: boolean
  opinion?: Opinion
  argument?: Argument | null
}

/** What whoever looked before had paid for already. */
export interface Begun {
  /** The work at the service that writes down what is said. */
  jobId: string | null
  /** What was set aside for that. Null when it wasn't today. */
  paidToday: number | null
  /** What was said, when only the look at that is missing. */
  heard: string | null
  said: Said
  note: (more: Said) => Promise<void>
}

const AGAIN_AFTER_MS = 100
/** Whoever was looking has stopped halfway by then. Longer than any one model may take. */
const LONGEST_LOOK = `interval '3 minutes'`

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** What was said goes with the look at it. When nobody came back for that, it goes after this. As SQL. */
export const OLD_WORDS_GO = `update safety_look set heard = null where heard is not null and heard_at < now() - interval '2 days'`

/** As SQL: nobody has to look again. Expects the version of the rules as $2, and how closely to look as $3. */
const IS_ENOUGH = `(safety_look.verdict is not null and safety_look.version >= $2 and (
  $3 = 'once' or safety_look.verdict = 'held' or safety_look.is_twice or ($3 = 'doubts' and safety_look.verdict = 'fine')))`

/** What was seen before, by fingerprint. Owns: safety_look. */
export function createLooks(db: DatabasePort, hasSecondLook: boolean) {
  /** What was said is still needed for the second look. */
  const isKept = (verdict: Verdict['verdict']) => hasSecondLook && verdict === 'unsure'

  /** Only one at a time gets it, together with the work of whoever began before. */
  async function claim(print: string, how: How, usual: string): Promise<Omit<Begun, 'note'> | null> {
    const [mine] = await db.query<Omit<Begun, 'note'>>(
      `insert into safety_look (print, version, said) values ($1, $2, coalesce((select jsonb_build_object('chances', said -> 'chances')
              from safety_look where print = $4 and version = $2 and said ? 'chances'), '{}'))
       on conflict (print) do update set version = excluded.version, began_at = now(), verdict = null, about = null,
              said = case when safety_look.version = excluded.version then safety_look.said else excluded.said end
        where case when safety_look.verdict is null then safety_look.began_at < now() - ${LONGEST_LOOK}
                   else not ${IS_ENOUGH} end
       returning listening as "jobId", case when paid_on = ${TODAY} then paid end as "paidToday", heard, said`,
      [print, RULES_VERSION, how, usual],
    )
    return mine ?? null
  }

  async function find(print: string, how: How): Promise<Verdict | null> {
    const [seen] = await db.query<Verdict>(
      `select verdict, about, help, sure, intimate, reasons from safety_look where print = $1 and ${IS_ENOUGH}`,
      [print, RULES_VERSION, how],
    )
    return seen ?? null
  }

  /** It takes a while until all have answered, so each answer also says that somebody is still looking. */
  const noteSaid = (print: string) => async (more: Said) => {
    await db.query('update safety_look set said = said || $2::jsonb, began_at = now() where print = $1', [
      print,
      JSON.stringify(more),
    ])
  }

  return {
    noteListening: async (print: string, jobId: string | null, paid: number) => {
      await db.query(`update safety_look set listening = $2, paid_on = ${TODAY}, paid = $3 where print = $1`, [
        print,
        jobId,
        paid,
      ])
    },
    noteHeard: async (print: string, text: string) => {
      await db.query('update safety_look set heard = $2, heard_at = now(), listening = null where print = $1', [
        print,
        text,
      ])
    },

    /**
     * However many ask at the same moment, one looks and the others wait for that. What the models say once they know
     * that somebody reported it is kept apart, or one report would close the same words for everybody.
     */
    async once(usual: string, how: How, look: (begun: Begun) => Promise<Verdict>): Promise<Verdict> {
      const print = how === 'reported' ? `${usual}/reported` : usual
      for (;;) {
        const mine = await claim(print, how, usual)
        if (mine) {
          try {
            const { verdict, about, help, sure, intimate, reasons } = await look({ ...mine, note: noteSaid(print) })
            await db.query(
              `update safety_look set verdict = $2, about = $3, help = $4, sure = $5, intimate = $6,
                      reasons = $7, is_twice = $8, listening = null, heard = case when $9 then heard end
                where print = $1 and version = $10`,
              [
                print,
                verdict,
                about,
                help,
                sure,
                intimate,
                reasons,
                how === 'reported',
                isKept(verdict),
                RULES_VERSION,
              ],
            )
            return { verdict, about, help, sure, intimate, reasons }
          } catch (error) {
            await db.query(`update safety_look set began_at = '-infinity' where print = $1`, [print])
            throw error
          }
        }
        const seen = await find(print, how)
        if (seen) return seen
        await sleep(AGAIN_AFTER_MS)
      }
    },
  }
}
