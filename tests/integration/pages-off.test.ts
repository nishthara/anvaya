import { expect, it } from 'vitest'
import { chooseAi } from '../../api/src/choose-ai'
import { must } from '../support/people'
import { createWorld } from '../support/world'

const limitsWith = async (settings: Record<string, string>) => {
  const world = await createWorld({ outside: { ai: chooseAi(settings), nextCallback: () => null } })
  return must(await world.browser()('seeLimits', {}))
}

it('a screen learns before whether AI types out pages here, so it never offers what isn’t there', async () => {
  expect(await limitsWith({ AI_PAGES: 'off' })).not.toHaveProperty('typesOutPages')
  expect(await limitsWith({})).toHaveProperty('typesOutPages', true)
})
