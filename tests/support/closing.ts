import type { Circle, Output } from '@anvaya/shared'
import type { Call } from '../../web/src/api/client'
import { send } from './circles'
import type { Proof } from './passkeys'
import { ARJUN } from './people'

/** Arjun runs most circles here. Anybody else says how they prove who they are. */
export const closeCircle = (
  call: Call,
  { id }: Pick<Circle, 'id'>,
  name: string,
  proof: Proof = { password: ARJUN.password },
) => send<object>(call, 'closeCircle', { circleId: id, name, proof })
/** Nobody says its name or proves anything. */
export const closePlainly = (call: Call, { id }: Pick<Circle, 'id'>) =>
  send<object>(call, 'closeCircle', { circleId: id })
export const seeClosure = (call: Call, { id }: Pick<Circle, 'id'>) =>
  send<Output<'seeClosure'>>(call, 'seeClosure', { circleId: id })
export const seeClosedCircles = (call: Call) => send<Output<'seeClosedCircles'>>(call, 'seeClosedCircles', {})
export const bringBack = (call: Call, { id }: Pick<Circle, 'id'>) =>
  send<object>(call, 'bringCircleBack', { circleId: id })

/** The 30 days are over for whatever was closed, and nothing else has grown older. */
export async function goesForGood(world: {
  db: { query: (sql: string) => Promise<unknown> }
  cleanUp: () => Promise<unknown>
  settle: () => Promise<void>
}): Promise<void> {
  await world.db.query(
    `update circle_member set removed_at = removed_at - interval '31 days' from circle
      where circle.id = circle_id and removed_at = closed_at`,
  )
  await world.db.query(`update circle set closed_at = closed_at - interval '31 days' where closed_at is not null`)
  await world.cleanUp()
  await world.settle()
}

/** An email proves nothing, and is here only to be refused. */
export const closeAccount = (call: Call, proof: Proof | { email: string }) =>
  send<object>(call, 'closeAccount', { proof })
