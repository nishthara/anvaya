import { all, print, setting, summarise, tell } from './github.js'
import { everyChangeSince, isBefore } from './history.js'
import { isOfTheApp } from './of-the-app.js'
import { isFromRelease, jobsOf, recordOf } from './proven.js'
import { oursOf } from './releases.js'

/**
 * Says in which release the live test was played with this same app, so that it isn't played again. When in doubt it
 * says nothing, and then this release plays it. It never ends red.
 */
const DAYS = 7
const DAY_MS = 86_400_000
/** As GitHub calls it, exactly. No other kind of live test counts. */
const LIVE_TEST = 'live-test / journeys'

const found = await playedBefore().catch((error) => ({
  why: `Nobody could look (${error instanceof Error ? error.message : 'nobody knows why'})`,
}))
if ('why' in found) {
  print(found.why)
  summarise(`${found.why}. So this release plays it.`)
  tell({ 'played-in': '', 'played-run': '' })
} else {
  const { version, run, changed } = found
  summarise(
    `**The live test isn’t played again.** It went well in ${version}, and nothing of the app changed since. Only this did:\n\n${changed.map((path) => `- ${path}`).join('\n')}`,
  )
  tell({ 'played-in': version, 'played-run': String(run) })
}

/** @returns {Promise<{ why: string } | { version: string, run: number, changed: string[] }>} */
async function playedBefore() {
  if (setting('LIVE_TEST') === 'required') return { why: 'Every release needs a live test of its own' }
  const releases = oursOf(await all('/releases'))
  const last = await madeBy(releases, setting('LAST'))
  // One step back and no more: that release has to have played it itself.
  const played = last?.live === 'went well' ? last : await madeBy(releases, last?.playedIn)
  if (played?.live !== 'went well') return { why: 'The last release doesn’t say that its live test went well' }

  const { version, commit, run } = played
  const job = (await jobsOf(run)).find(({ name, conclusion }) => name === LIVE_TEST && conclusion === 'success')
  const ago = Date.now() - Date.parse(job?.completed_at ?? '')
  // Also when it isn't a time at all.
  if (!(ago >= 0 && ago <= DAYS * DAY_MS)) return { why: `The live test of ${version} is more than ${DAYS} days ago` }
  // From that very commit. So many small changes can't add up unseen.
  if (!isBefore(commit)) return { why: `${version} isn’t a part of this` }
  const changed = everyChangeSince(commit)
  const other = changed.find(isOfTheApp)
  if (other !== undefined) return { why: `The app changed since ${version}, or what plays it: ${other}` }
  return { version, run, changed }
}

/**
 * What a release says about itself, when a run of Release really made it.
 *
 * @param {import('./releases.js').Release[]} releases
 * @param {string | null | undefined} version
 */
async function madeBy(releases, version) {
  const release = releases.find(({ tag_name: tag }) => tag === version)
  const found = release ? await recordOf(release) : null
  return found && 'record' in found && (await isFromRelease(found.record)) ? found.record : null
}
