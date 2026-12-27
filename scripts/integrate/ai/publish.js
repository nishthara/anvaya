import './falls.js'
import process from 'node:process'
import { all, must, print, runUrl, Said, setting } from '../github.js'
import { isOurs } from '../issues.js'
import { placeFor } from './branches.js'
import { bestRound, commentFor, MARKER } from './comment.js'
import { findDesign } from './design.js'
import { remarksLeft, stateAfter, triedIn } from './files.js'
import { openRepository } from './git.js'
import { askNow } from './now.js'
import { leftOf } from './progress.js'
import { recordOfScreens } from './record.js'
import { problemsWith } from './rules.js'
import { settings } from './settings.js'
import { paidSoFar } from './turns.js'
import { endOf, planOf } from './work.js'
/** @import { State } from './round.js' */

// Knows neither the key nor anything it would have to run. It never writes to the branch of the pull request.
const [number, head] = [Number(setting('NUMBER')), setting('HEAD')]
const KEPT = `A model connected the screens, but its work is in no branch. [The run](${runUrl()}) keeps it for 7 days.`
const plays = setting('PLAYS').split(' ')

/** What came of the rounds, as one commit that is in no branch yet. @param {State} last */
function prepare(last) {
  const repository = openRepository(setting('GITHUB_WORKSPACE'))
  repository.fetch(setting('MAIN'), head)
  const together = repository.together(setting('MAIN'), head)
  if (together === null) throw new Said('It can’t be put together with main any more')
  const design = findDesign(repository, together, setting('DESIGN'))
  const { files, folders, joins, others } = design
  const plan = planOf(repository, { main: setting('MAIN'), together, design })
  const now = { state: last, tried: last.usable ? triedIn(last, files, plays[last.round - 1] ?? '') : null }
  const best = bestRound([...last.before, now])
  if (!best) {
    const progress = { screens: last.screens, left: leftOf(plan.parts, last.screens), empty: plan.empty }
    return { best, repository, commit: null, why: '', progress }
  }
  const { changes, screens, refused, left } = endOf(best, last, { design, plan })
  const progress = { screens, left, refused, empty: plan.empty }
  if (Object.keys(changes).length === 0) {
    return { best, repository, commit: null, why: 'Nothing that the model wrote could stay.', progress }
  }
  // The rules are asked again, because the files came through a run that played the pull request.
  const wrong = problemsWith({ before: files, after: changes, folders, joins, others })
  if (wrong.length > 0)
    return { best, repository, commit: null, why: 'Our rules refused what the model wrote.', progress }
  const message = `Connect the screens of #${String(number)} to the backend\n\nWritten by a model and played in rehearsal. The owners decide what comes of it.\n\n${recordOfScreens(screens, left)}\n`
  // On top of the designer's own commit, with nothing of main in it.
  const commit = repository.commit(repository.change(head, changes), head, message)
  return { best, repository, commit, why: '', progress }
}

/** @param {State} last */
async function publish(last) {
  const { best, repository, commit, why, progress } = prepare(last)
  if (commit === null) return { pushed: null, best: null, why, progress }
  const place = await placeFor(number)
  if (place === null) {
    return {
      pushed: null,
      best,
      progress,
      why: `${KEPT} All branches called integrated/${String(number)} hold work of somebody.`,
    }
  }
  // It took a while until here. Whoever closed it, pushed or took the label off meanwhile is heard.
  const may = await askNow(number, head, 'publish')
  if (!may.go) return { stopped: may.why }
  try {
    repository.push(commit, place, setting('GITHUB_TOKEN'))
  } catch {
    process.exitCode = 1
    return { pushed: null, best, progress, why: `${KEPT} GitHub didn’t take the branch ${place.name}.` }
  }
  return { pushed: { commit, branch: place.name, spared: place.spared }, best, progress, why: '' }
}

async function tell() {
  const may = await askNow(number, head, 'publish')
  if (!may.go) return `Nothing is written. ${may.why}`
  const last = Array.from({ length: settings.rounds }, (_, i) => stateAfter(i + 1)).findLast((state) => state !== null)
  const done = last ? await publish(last) : { pushed: null, best: null, why: '' }
  if (done.stopped !== undefined) return `Nothing is written. ${done.stopped}`

  const state = last ? { ...last, number, sha: head } : null
  const repository = setting('GITHUB_REPOSITORY')
  // Without it there is a comment all the same.
  const paid = settings.provider === 'tokenFactory' ? await paidSoFar().catch(() => null) : null
  const body = commentFor({ repository, ...done, last: state, backend: remarksLeft(), paid })
  const path = `/issues/${String(number)}/comments`
  const ours = (await all(path)).find((one) => isOurs(one) && String(one.body).startsWith(MARKER))
  if (ours) await must('PATCH', `/issues/comments/${String(Number(ours.id))}`, { body })
  else await must('POST', path, { body })
  return done.pushed ? 'The branch is there, and the comment too.' : 'There is no branch, only a comment.'
}

print(await tell())
