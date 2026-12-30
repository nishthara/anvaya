import { expect, it, vi } from 'vitest'
import type { Step } from '../support/names-owner'
import { faultsOf, goes, walks } from '../support/names-walk'
import type { Chooses } from '../support/names-walk'
import { numbersFrom } from '../support/safety-walk'

vi.setConfig({ testTimeout: 7_200_000 })

/** Some orders of five steps. By hand, `SOME=2000 WALK_SEED=77` goes further. */
const SOME = Number(process.env.SOME ?? 60)
const LONGEST = 5
const next = numbersFrom(Number(process.env.WALK_SEED ?? 23))
const goesAnywhere: Chooses = (done, can) =>
  done.length < LONGEST ? (can[Math.floor(next() * can.length)] ?? null) : null

/** One person speaks of each new picture. Another spoke only of the name, and before a yes, or has gone since. */
const WITH_ONE: Step[][] = [
  ['another picture', 'suresh child_sexual', 'another picture', 'suresh child_sexual'],
  [
    'suresh other',
    'kavya child_sexual',
    'yes to the last',
    'another picture',
    'kavya child_sexual',
    'another picture',
    'kavya child_sexual',
  ],
  ['suresh threats', 'kavya child_sexual', 'yes to the last', 'another picture', 'kavya child_sexual'],
  [
    'suresh threats',
    'kavya other',
    'yes to the first',
    'another picture',
    'suresh child_sexual',
    'yes to the last',
    'another picture',
    'suresh child_sexual',
  ],
  ['suresh threats', 'kavya other', 'yes to the first', 'another picture', 'suresh intimate', 'a held city'],
  [
    'suresh threats',
    'kavya other',
    'yes to the first',
    'another picture',
    'suresh child_sexual',
    'kavya other',
    'another picture',
  ],
  ['suresh threats', 'suresh intimate', 'kavya intimate', 'yes to the first', 'yes to the first'],
  ['suresh threats', 'suresh intimate', 'kavya intimate', 'yes to the last', 'yes to the first'],
  ['suresh threats', 'kavya threats', 'suresh child_sexual', 'yes to the first', 'a held city'],
  ['suresh threats', 'kavya threats', 'suresh child_sexual', 'yes to the last', 'another picture'],
  ['suresh threats', 'kavya intimate', 'yes to the first', 'yes to the first', 'another picture', 'suresh intimate'],
  ['suresh threats', 'kavya intimate', 'yes to the last', 'another picture', 'suresh intimate'],
  ['suresh threats', 'a held picture', 'asks', 'yes to the last', 'yes to the first'],
  ['suresh threats', 'a held picture', 'asks', 'yes to the first', 'yes to the first'],
  ['suresh other', 'kavya other', 'kavya intimate', 'yes to the first', 'another picture', 'suresh intimate'],
  ['lata intimate', 'a held picture', 'another name', 'asks', 'suresh child_sexual'],
  ['lata child_sexual', 'lata goes', 'suresh other', 'yes to the first', 'suresh threats'],
  ['suresh other', 'kavya child_sexual', 'another picture', 'yes to the first', 'kavya child_sexual'],
  ['suresh threats', 'suresh child_sexual', 'no to the last', 'asks', 'yes to the last', 'another name'],
  ['suresh child_sexual', 'suresh other', 'without a picture', 'kavya child_sexual', 'no to the first'],
  ['suresh child_sexual', 'another name', 'another picture', 'suresh child_sexual', 'yes to the first', 'another name'],
  ['suresh child_sexual', 'another name', 'another picture', 'suresh child_sexual', 'no to the first', 'another name'],
]

/** SPEC 22.5: a no holds until an admin takes it back, every case can be answered, and two people always reach the admins. */
it('whatever happens to a name and its picture, a no holds, admins hear of it, and nobody loses a harmless name', async () => {
  const all = await walks([...WITH_ONE.map(goes), ...Array<Chooses>(SOME).fill(goesAnywhere)])
  expect(faultsOf(all)).toEqual([])
})
