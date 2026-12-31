import type { KeptQuestion } from '../api/src/core/kept-question'
import { IS_LETTER_THERE } from '../api/src/core/letters/there'
import { WITH_NEWS } from '../api/src/core/stories/news'
import { LAST_ARRIVED, TIMELINE } from '../api/src/core/timelines/entries'
import { WITH_NEW_THINGS } from '../api/src/core/timelines/new'

/** All of them. */
export const KEPT: KeptQuestion<unknown>[] = [IS_LETTER_THERE, LAST_ARRIVED, WITH_NEW_THINGS, WITH_NEWS, TIMELINE]

/** What the function says between its quotes. */
export const bodyOf = ({ sql }: KeptQuestion<unknown>) => `
begin
  return query select row_to_json(kept) from (${sql}) kept;
end `

/**
 * Postgres would go on planning the heaviest anew, because it can't tell what planning costs. So it is told to keep them.
 * And never to compile them, which takes longer than they do, whoever is signed in: 0101 says so only for the app's login.
 */
export const functionOf = (question: KeptQuestion<unknown>) =>
  `create function ${question.name}(${question.takes.join(', ')}) returns setof json
  language plpgsql stable set plan_cache_mode = force_generic_plan set jit = off as $kept$${bodyOf(question)}$kept$;
`
