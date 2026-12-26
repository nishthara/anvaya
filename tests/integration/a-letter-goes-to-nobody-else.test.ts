import { expect, it } from 'vitest'
import { createPosting } from '../../web/src/flows/posting'
import { relativeIn } from '../support/circles'
import { fakeMicrophone, fakeSound } from '../support/flows'
import { has, seeLetters } from '../support/letters'
import { losing } from '../support/losing'
import { arjunStartsACircle, must } from '../support/people'
import { createWorld } from '../support/world'

it('a letter whose answer was lost never goes to somebody else instead, nor twice', async () => {
  const world = await createWorld()
  const { arjun, circle } = await arjunStartsACircle(world)
  const appa = await relativeIn(world, circle, 'Raman')
  const amma = await relativeIn(world, circle, 'Lakshmi')
  const flow = createPosting({
    ...{ call: losing(arjun, 'sendLetter'), listen: fakeMicrophone().listen, sound: fakeSound },
    put: () => Promise.resolve(true),
    start: { circleId: circle.id, personId: appa.id },
  })
  await flow.open()
  flow.write('Only for you')
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'writing', trouble: 'offline' })

  flow.chooseReader(amma.id)
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'writing', trouble: 'already_sent', reader: { personId: amma.id } })
  expect(await has(amma.call)).toEqual({ letters: [], coming: 0 })

  // Pressed again, also for everybody, and at last for him: it is the one that arrived.
  await flow.send()
  flow.sendTo('everybody')
  flow.when({ is: 'slow_post' })
  await flow.send()
  expect(flow.now()).toMatchObject({ show: 'writing', trouble: 'already_sent' })
  flow.when({ is: 'now' })
  flow.sendTo('one')
  flow.chooseReader(appa.id)
  await flow.send()
  flow.close()
  expect(flow.now()).toMatchObject({
    show: 'shared',
    reader: { personId: appa.id },
    things: [{ kind: 'letter', only: { person: { personId: appa.id } } }],
  })
  expect(must(await seeLetters(arjun)).items).toHaveLength(1)
  expect(await has(appa.call)).toEqual({ letters: ['Only for you'], coming: 0 })
  expect(await has(amma.call)).toEqual({ letters: [], coming: 0 })
  expect(world.problems).toEqual([])
}, 60_000)
