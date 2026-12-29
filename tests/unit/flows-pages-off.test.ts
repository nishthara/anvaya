import { expect, it } from 'vitest'
import { createPosting } from '../../web/src/flows/posting'
import { fakeMicrophone, fakeSound, scripted, yes } from '../support/flows'

const none = yes({ items: [], next: null })
const LENGTHS = { messageSeconds: 60, storySeconds: 300 }

it('whoever shares something is offered typing out a page only where the server says that it does', async () => {
  const offered = async (limits: object) => {
    const { call } = scripted({
      ...{ seeProfile: yes({ id: 'arjun' }), seeCircles: none, seeConsents: none, seeLimits: yes(limits) },
    })
    const put = () => Promise.resolve(true)
    const flow = createPosting({ call, put, listen: fakeMicrophone().listen, sound: fakeSound })
    await flow.open()
    return flow.now()
  }
  expect(await offered({ ...LENGTHS, typesOutPages: true })).toMatchObject({ show: 'writing', typesOutPages: true })
  expect(await offered(LENGTHS)).toMatchObject({ show: 'writing', typesOutPages: false })
})
