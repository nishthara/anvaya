import { expect, it } from 'vitest'
import { createMemory, seeMemory } from '../support/memories'
import { must } from '../support/people'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('memory')
const [OWNERS, OTHERS] = ['Nothing is in it yet.', 'There is nothing here for you to open yet.']

it('Only Arjun reads that nothing is in his memory, and Paati that there is nothing for her to open', async () => {
  const play = played()
  const { origin, arjun, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const { id } = must(await createMemory(call, { title: 'Our summer', circleIds: [circle.id] }))
  await expect.poll(async () => (await seeMemory(paatiCall, id)).ok, { timeout: 15_000 }).toBe(true)

  await arjun.open(`${origin}/memories/${id}`)
  await paati.open(`${origin}/memories/${id}`)
  const reads = (phone: typeof arjun) => () => phone.tab.run('document.body.innerText')
  await expect.poll(reads(arjun), { timeout: 15_000 }).toContain(OWNERS)
  await expect.poll(reads(paati), { timeout: 15_000 }).toContain(OTHERS)
  await told('Kamala', 'reads that there is nothing for her to open yet')
  expect(await reads(arjun)()).not.toContain(OTHERS)
  expect(await reads(paati)()).not.toContain(OWNERS)
}, 120_000)
