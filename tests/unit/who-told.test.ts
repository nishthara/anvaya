import { expect, it } from 'vitest'
import { whoTold } from '../../web/src/flows'
import { wordsFrom } from '../../web/src/flows/words'
import { en } from '../../web-grey/src/copy/en'

const name = 'Paati'

it('asks for a voice only where there is one, and else who wrote it', () => {
  const { listen } = wordsFrom(en, null).words
  const heard = whoTold(listen.confirm, { hasAudio: true })
  expect([heard.title({ name }), heard.yes({ name })]).toEqual(["Is this Paati's voice?", "Yes, that's Paati's voice"])
  const typed = whoTold(listen.confirm, { hasAudio: false })
  expect([typed.title({ name }), typed.yes({ name })]).toEqual(['Did Paati write this?', 'Yes, Paati wrote this'])
})
