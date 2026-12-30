import { expect, it, vi } from 'vitest'
import type { Step } from '../support/names-owner'
import { faultsOf, goes, walks } from '../support/names-walk'
import type { Walked } from '../support/names-walk'

vi.setConfig({ testTimeout: 7_200_000 })

/** All orders of so many steps. By hand, `ALL_OF=3` goes further. */
const ALL_OF = Number(process.env.ALL_OF ?? 2)

/** SPEC 22.5, like `names-walk`, which goes further and not everywhere. */
it('in every order of the first steps, a no holds, admins hear of it, and nobody loses a harmless name', async () => {
  const all: Walked[] = []
  let ways: Step[][] = [[]]
  for (let length = 0; length <= ALL_OF; length += 1) {
    const walked = await walks(ways.map(goes))
    all.push(...walked)
    ways = walked.flatMap(({ steps, next }) => next.map((one) => [...steps, one]))
  }
  expect(faultsOf(all)).toEqual([])
})
