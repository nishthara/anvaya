import { rm } from 'node:fs/promises'
import process from 'node:process'
import { clearTimeout, setTimeout } from 'node:timers'

/** Together with clearing away, this has to fit into the ten seconds that Vitest gives to what happens after tests. */
const ENDS_WITHIN_MS = 4000

/**
 * Call it as soon as Chrome was started, with `stderr` as a pipe. What it returns ends Chrome with all its helpers.
 * They go on for a moment after Chrome itself has ended, and still write into its folder. Each of them holds the pipe,
 * so it closes with the last one.
 *
 * @param {import('node:child_process').ChildProcess} chrome
 * @param {number} [within] how long it may take, in milliseconds
 * @returns {() => Promise<void>}
 */
export function endsWholly(chrome, within = ENDS_WITHIN_MS) {
  // Nobody reads it, but when it is full, Chrome waits.
  chrome.stderr?.resume()
  const ended = new Promise((resolve) => chrome.once('close', resolve).once('error', resolve))
  return async () => {
    const late = setTimeout(() => {
      chrome.kill('SIGKILL')
      // Its helpers may live on. Without the pipe nobody waits for them.
      chrome.stderr?.destroy()
    }, within)
    chrome.kill()
    await ended
    clearTimeout(late)
  }
}

/** Never fails: what is left in a folder for temporary files says nothing about what was done in it. @param {string} folder */
export const clearAway = (folder) =>
  rm(folder, { recursive: true, force: true, maxRetries: 8 }).catch((/** @type {Error} */ error) => {
    process.stderr.write(`${folder} couldn’t be cleared away: ${error.message}\n`)
  })
