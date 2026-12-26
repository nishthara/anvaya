import { expect, it } from 'vitest'
import { whoTold } from '../../web/src/flows'
import { wordsFrom } from '../../web/src/flows/words'
import { en as grey } from '../../web-grey/src/copy/en'
import { en as lamp } from '../../web-lamp/src/copy/en'

const name = 'Paati'

it.each([
  ['grey', grey],
  ['lamp', lamp],
])('asks for a voice only where there is one, and else who wrote it: %s', (_design, en) => {
  const { listen } = wordsFrom(en, null).words
  const heard = whoTold(listen.confirm, { hasAudio: true })
  expect([heard.title({ name }), heard.yes({ name })]).toEqual(["Is this Paati's voice?", "Yes, that's Paati's voice"])
  const typed = whoTold(listen.confirm, { hasAudio: false })
  expect([typed.title({ name }), typed.yes({ name })]).toEqual(['Did Paati write this?', 'Yes, Paati wrote this'])
})
