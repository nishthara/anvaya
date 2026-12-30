import { summarise, tell } from './github.js'
import { isEnough, redOnesBefore } from './live-tests-before.js'

/** Says which live test this release plays. The big one, unless it was red often enough. When in doubt, the big one. */
try {
  const red = await redOnesBefore()
  if (isEnough(red)) {
    summarise('**This release plays only the small live test.** The last three big ones went wrong.')
    tell({ what: 'one family', before: JSON.stringify(red) })
  } else tell({ what: 'all', before: '[]' })
} catch (error) {
  const why = error instanceof Error ? error.message : 'nobody knows why'
  summarise(`Nobody could read how the last live tests went (${why}), so this release plays the big one.`)
  tell({ what: 'all', before: '[]' })
}
