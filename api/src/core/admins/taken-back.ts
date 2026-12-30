import { isAskedAgain, isOfItsFiles, isSerious } from '../../access/decided'
import type { DatabasePort } from '../../integrations/ports'
import { IS_ENOUGH } from './case'

/** As SQL: something serious is still said of what the case is about, or of a file in the thing. Expects its files as $2. */
const IS_SAID = `(${IS_ENOUGH} and exists (
  select 1 from report join safety_check looked on looked.id = report.check_id
   where looked.thing_id = admin_case.thing_id and ${isSerious('report.category')}
     and (report.content = admin_case.content or ${isOfItsFiles('$2')})))`
/** Only a report made it, and no admin has answered or closed anything for it. */
const IS_ONLY_REPORTED = `(why = 'reported' and decision = 'waiting' and stands is null and check_id is not null
  and not exists (select 1 from admin_closure where case_id = admin_case.id))`

/**
 * What nobody says any more is no reason for a case. So it goes, and what is reported later begins a new one, of which
 * the admins hear. If its author has asked for a look, that is what is left. And what an admin had left open before
 * somebody asked for more holds again, for whoever has said something meanwhile, too. But a question of its author goes
 * on waiting for as long as it is closed.
 */
export async function forgetTakenBack(tx: DatabasePort, thingId: string, paths: string[]): Promise<void> {
  await tx.query(
    `delete from admin_case where thing_id = $1 and disputes = 0 and ${IS_ONLY_REPORTED} and not ${IS_SAID}`,
    [thingId, paths],
  )
  await tx.query(
    `update admin_case set why = 'disputed', version = version + 1,
            about = (select about from safety_check where thing_id = $1)
      where thing_id = $1 and disputes > 0 and ${IS_ONLY_REPORTED} and not ${IS_SAID}`,
    [thingId, paths],
  )
  await tx.query(
    `with back as (
       update admin_case set decision = 'open', is_disputed = false, version = version + 1
        where thing_id = $1 and why = 'reported' and stands = 'open' and decision = 'waiting' and not ${isAskedAgain}
          and (not is_disputed or exists (select 1 from safety_check where thing_id = $1 and status = 'fine'))
       returning content)
     update report set answered = true
      where check_id = (select id from safety_check where thing_id = $1) and content in (select content from back)`,
    [thingId],
  )
}
