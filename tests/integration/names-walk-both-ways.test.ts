import { expect, it, vi } from 'vitest'
import type { Step } from '../support/names-owner'
import { faultsOf, walks } from '../support/names-walk'
import type { Chooses, Walked } from '../support/names-walk'
import { numbersFrom } from '../support/safety-walk'

vi.setConfig({ testTimeout: 7_200_000 })

/** By hand, `SOME=200 WALK_SEED=77` goes further. */
const SOME = Number(process.env.SOME ?? 10)
const next = numbersFrom(Number(process.env.WALK_SEED ?? 23))
const FIRST: Step[][] = [
  ['suresh threats', 'kavya intimate'],
  ['suresh threats', 'kavya child_sexual'],
  ['suresh threats', 'suresh intimate', 'kavya intimate'],
  ['suresh threats', 'kavya threats', 'suresh intimate'],
  ['suresh threats', 'a held picture', 'asks'],
]
const AFTER: Step[] = ['another picture', 'without a picture', 'another name', 'another name']
const LONGEST = 6

/** The same steps until two cases wait, then an answer to each, and then what its owner changes. */
function answers(begins: Step[], numbers: number[], both: Step[]): Chooses {
  let answered = -1
  return (done, can) => {
    const isWaiting = done.length >= begins.length && can.includes('yes to the last')
    if (answered < 0 && isWaiting) answered = done.length
    if (answered >= 0) return [...both, ...AFTER][done.length - answered] ?? null
    if (done.length >= LONGEST) return null
    return begins[done.length] ?? can[Math.floor((numbers[done.length] ?? 0) * can.length)] ?? null
  }
}
const SAYS = ['yes', 'no'] as const
const ways = SAYS.flatMap((one) =>
  SAYS.map((other): [Step[], Step[]] => [
    [`${one} to the first`, `${other} to the last`],
    [`${other} to the last`, `${one} to the first`],
  ]),
)

/** From the second answer on. */
const ends = ({ steps, stood }: Walked) => stood.slice(steps.findLastIndex((step) => step.includes(' to the ')))

/** SPEC 22.5: which of two cases an admin answers first makes no difference. */
it('the same answers in another order end the same for a name and the picture beside it', async () => {
  const begins = [...FIRST, ...Array<Step[]>(SOME).fill([])]
  const pairs = begins.flatMap((begin) => {
    const numbers = Array.from({ length: LONGEST }, next)
    return ways.flatMap((pair) => pair.map((both) => answers(begin, numbers, both)))
  })
  const all = await walks(pairs)
  const differ = all.flatMap((one, at) => {
    const other = all[at + 1]
    if (at % 2 === 1 || !other || one.steps.join() === other.steps.join()) return []
    const [a, b] = [ends(one), ends(other)]
    const step = a.findIndex((each, here) => each !== b[here])
    return step < 0 && a.length === b.length
      ? []
      : [`${one.steps.join(', ')}: ${String(a[step])}; the other way round: ${String(b[step])}`]
  })
  expect(differ).toEqual([])
  expect(faultsOf(all)).toEqual([])
})
