import { expect, it, vi } from 'vitest'
import tamil from '../../web-grey/src/copy/languages/ta-IN.json'
import { VOICES, WEBM } from '../support/made/voices'
import { put } from '../support/local'
import { asks, says, TOLD } from '../support/gatherings'
import { must } from '../support/people'
import { fitsLargeLetters } from './support/family'
import { paatiAtHome } from './support/paati'
import { playsWithTwoPhones } from './support/two-phones'

// Her phone is in Tamil, and Anvaya opens in it.
const READ = tamil.byAi.sentences['home.read'].to
const LISTEN = tamil.byAi.sentences['home.listen'].to
const PATIENT = { timeout: 15_000 }

// It offers Tamil also as long as no person has checked it.
vi.stubEnv('UNCHECKED_LANGUAGES', 'yes')
const played = playsWithTwoPhones('home says read')

it('Home offers Paati to read what Arjun wrote, and to listen to what he said', async () => {
  const play = played()
  const { origin, other: phone, told } = play
  const { arjun, paati, circle } = await paatiAtHome(play)
  const him = must(await arjun('seeProfile', {}))
  const asked = async (text: string) => must(await asks(paati, circle, him, text)).thread.id
  const reads = () => phone.tab.run('document.body.innerText') as Promise<string>

  const written = await asked('Where did you two meet?')
  await says(arjun, written, TOLD)
  await phone.open(`${origin}/`)
  expect(await phone.says('home.new-answer')).toContain(READ)
  expect(await reads()).not.toContain(LISTEN)
  await told('Kamala', 'may read what he wrote')
  await fitsLargeLetters(phone)
  await phone.taps('home.new-answer')
  await expect.poll(reads, PATIENT).toContain(TOLD)

  const recording = VOICES['audio/webm']?.() ?? new Uint8Array()
  const { audioId, uploadUrl } = must(await arjun('startUpload', { ...WEBM, bytes: recording.length }))
  expect((await put(uploadUrl, recording)).ok).toBe(true)
  const threadId = await asked('What did it smell like?')
  must(await arjun('reply', { threadId, said: { kind: 'audio', audioId } } as never))
  await phone.open(`${origin}/`)
  expect(await phone.says('home.new-answer')).toContain(LISTEN)
  await told('Kamala', 'may listen to what he said')
  await phone.taps('home.new-answer')
  await phone.sees('go.back')
}, 90_000)
