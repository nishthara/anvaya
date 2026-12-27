import { expect, it } from 'vitest'
import { madeUpRecording, put } from '../support/local'
import { ask, must, QUESTION } from '../support/people'
import { arjunAndPaati } from './support/family'
import { playsWithTwoPhones } from './support/two-phones'

const played = playsWithTwoPhones('puppets-end')
const WITH = { latency: 0, downloadThroughput: -1, uploadThroughput: -1 }

it('Paati ends the puppets of her story, and hears it when that hasn’t worked', async () => {
  const play = played()
  const { origin, other: paati, told } = play
  const { call, circle, paati: paatiCall } = await arjunAndPaati(play)
  const her = must(await paatiCall('seeProfile', {}))
  const asked = { circleId: circle.id, tellerId: her.id, question: QUESTION, withoutJoining: false }
  const threadId = must(await ask(call, asked)).thread.id
  must(await paatiCall('setConsent', { kind: 'ai_processing', granted: true }))
  const recording = madeUpRecording()
  const contentType = 'audio/webm'
  const { audioId, uploadUrl } = must(await paatiCall('startUpload', { contentType, bytes: recording.length }))
  expect((await put(uploadUrl, recording)).ok).toBe(true)
  const { id: turnId } = must(await paatiCall('reply', { threadId, said: { kind: 'audio', audioId } }))
  // Nobody else hears a recording before it has been looked at.
  await expect.poll(async () => (await call('confirmSpeaker', { turnId })).ok, { timeout: 15_000 }).toBe(true)
  const show = { turnId, status: 'approved' as const, keepScenes: [0, 1] }
  await expect.poll(async () => (await call('directShow', show)).ok, { timeout: 15_000 }).toBe(true)

  await paati.open(`${origin}/threads/${threadId}`)
  await paati.taps('puppets.open')
  await paati.taps('puppets.end')
  await paati.tab.ask('Network.enable')
  await paati.tab.ask('Network.emulateNetworkConditions', { offline: true, ...WITH })
  await paati.taps('puppets.yes-end')
  await paati.sees('puppets.trouble')
  expect(await paati.says('puppets.trouble')).toContain('Please try again once you are online')
  await told('Kamala', 'hears that there is no connection')
  expect(must(await call('seeShow', { turnId })).status).toBe('approved')

  await paati.tab.ask('Network.emulateNetworkConditions', { offline: false, ...WITH })
  await paati.taps('puppets.yes-end')
  await expect.poll(async () => must(await call('seeShow', { turnId })).status).not.toBe('approved')
  await expect.poll(() => paati.isThere('puppets.stage')).toBe(false)
}, 180_000)
