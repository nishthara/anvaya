import type { Output } from '@anvaya/shared'
import { expect, it, vi } from 'vitest'
import { linkTokenIn } from '../support/browser'
import { PASSWORD, send } from '../support/circles'
import { joins, seesInvitation } from '../support/invitations'
import { arjunStartsACircle, must } from '../support/people'
import { createWorld } from '../support/world'

vi.setConfig({ testTimeout: 30_000 })

it('of two invitations with the same name, the very one that was just made is taken back', async () => {
  const world = await createWorld()
  const { arjun, circle } = await arjunStartsACircle(world)
  const who = { kind: 'new', name: 'Meera', callName: 'Meera', language: 'en-IN' }
  const invites = async (more: object = {}) =>
    must(await send<Output<'invite'>>(arjun, 'invite', { circleId: circle.id, who, ...more }))
  const takesBack = (invitationId: string) =>
    send<Output<'takeBackInvitation'>>(arjun, 'takeBackInvitation', { circleId: circle.id, invitationId })

  const [first, second] = [await invites(), await invites()]
  expect(first.invitationId).not.toBe(second.invitationId)
  must(await takesBack(second.invitationId))
  const look = ({ linkUrl }: Output<'invite'>) => seesInvitation(world.browser(), linkTokenIn(linkUrl ?? ''))
  expect(await look(second)).toEqual({ ok: false, error: 'link_unusable' })
  must(await look(first))

  // Also where an email carries it. Whether somebody has an account with that email makes no difference to the answer.
  const answers = [await invites({ email: 'arjun@example.com' }), await invites({ email: 'nobody@example.com' })]
  for (const answer of answers) {
    expect(answer).toEqual({ done: true, invitationId: expect.any(String) as string, linkUrl: null })
    must(await takesBack(answer.invitationId))
  }

  // Once somebody has joined with it, there is nothing to take back.
  const login = { email: 'meera@example.com', password: PASSWORD }
  must(await joins(world.browser(), linkTokenIn(first.linkUrl ?? ''), login))
  expect(await takesBack(first.invitationId)).toEqual({ ok: false, error: 'not_found' })
  expect(world.problems).toEqual([])
})
