import { ask, must, Said, setting } from '../github.js'
import { isOurCommit, recordIn } from './record.js'

const MOST = 9

/** The branches a pull request may have, the first one first. @param {number} number */
const namesOf = (number) =>
  Array.from({ length: MOST }, (_, i) => `integrated/${String(number)}${i === 0 ? '' : `-${String(i + 1)}`}`)

/** Those that are there, and what they end in. @param {number} number @returns {Promise<Map<string, string>>} */
async function branchesOf(number) {
  const names = namesOf(number)
  const refs = await must('GET', `/git/matching-refs/heads/integrated/${String(number)}`)
  return new Map(
    refs
      .map((/** @type {any} */ { ref, object }) => [String(ref).replace('refs/heads/', ''), String(object.sha)])
      .filter((/** @type {[string, string]} */ [name]) => names.includes(name)),
  )
}

/** Whether we wrote and pushed what a branch ends in, and what it says about the screens. @param {string} name @param {string} sha */
async function lookAt(name, sha) {
  const commit = await must('GET', `/git/commits/${sha}`)
  const isOurs = isOurCommit(commit) && (await isPushedByUs(name, sha))
  return { commit, isOurs, record: isOurs ? recordIn(String(commit.message)) : null }
}

/** Our newest work for a pull request, for any commit of it, so that the next run can go on from there. @param {number} number */
export async function earlierOf(number) {
  const found = []
  for (const [name, sha] of await branchesOf(number)) {
    const { commit, record } = await lookAt(name, sha)
    if (record) found.push({ sha, date: String(commit.committer.date) })
  }
  return found.sort((one, other) => one.date.localeCompare(other.date)).at(-1)?.sha ?? null
}

/** Only our own workflow writes there with this name. @param {string} name @param {string} sha */
async function isPushedByUs(name, sha) {
  const ref = encodeURIComponent(`refs/heads/${name}`)
  const { status, body } = await ask('GET', `/activity?ref=${ref}&per_page=100`)
  if (status !== 200) return false
  return body.find((/** @type {any} */ { after }) => after === sha)?.actor?.login === 'github-actions[bot]'
}

/**
 * The branch that has something on top of this commit already, whoever wrote it, or null. Not one of ours that says
 * itself that screens are left.
 * @param {number} number @param {string} sha
 */
export async function doneIn(number, sha) {
  for (const [name, end] of await branchesOf(number)) {
    const { status, body } = await ask('GET', `/compare/${encodeURIComponent(sha)}...${end}`)
    if (status !== 200 && status !== 404) throw new Said(`GitHub answered ${String(status)} about a branch`)
    const isOnTop = status === 200 && body.merge_base_commit?.sha === sha && body.ahead_by > 0
    if (isOnTop && !(await lookAt(name, end)).record?.left.length) return name
  }
  return null
}

/**
 * Where a commit may go without taking away anybody's work: a new branch, or one that ends in a commit of ours that
 * nobody has built on or opened a pull request from. Null when there is none left.
 * @param {number} number
 * @returns {Promise<{ name: string, was: string, spared: string[] } | null>} `was` is empty for a new one, and `spared`
 *   are those before it
 */
export async function placeFor(number) {
  const there = await branchesOf(number)
  const names = namesOf(number)
  for (const [i, name] of names.entries()) {
    const was = there.get(name)
    const spared = names.slice(0, i)
    if (was === undefined) return { name, was: '', spared }
    if (!(await lookAt(name, was)).isOurs) continue
    const [owner = ''] = setting('GITHUB_REPOSITORY').split('/')
    const head = encodeURIComponent(`${owner}:${name}`)
    const pulls = await must('GET', `/pulls?state=open&head=${head}`)
    if (pulls.length === 0) return { name, was, spared }
  }
  return null
}
