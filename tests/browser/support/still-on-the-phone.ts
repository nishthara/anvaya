import { expect } from 'vitest'
import { asks } from '../../support/gatherings'
import { must } from '../../support/people'
import { takeDown } from '../../support/taken-down'
import { createPost } from '../../support/timelines'
import { fitsLargeLetters } from './family'
import { familyWithFiles, PAINTS } from './photos-in-a-story'
import { talks } from './play'
import type { Played } from './two-phones'

const PHOTO = PAINTS('#cfe3f5', 'Who is this?')
const PLAYS = `document.querySelector('[data-step="answer.mine"] button').click()`
const IS_STILL_THERE = 'What you recorded is still on this phone, and you can hear it.'

/** The question goes while Paati answers it from an account, and Appa by a link. */
export async function staysOnThePhone(play: Played): Promise<void> {
  const { origin, local, arjun: his, other: hers, told } = play
  const { call, circle, paatiId, meera, sends } = await familyWithFiles(play)
  await sends(call, PHOTO)
  const { thread } = must(await asks(call, circle, { id: paatiId }, 'Who is this?'))
  await sends(call, PHOTO)
  const { members } = must(await call('seeCircle', { circleId: circle.id }))
  const appa = members.find(({ joined }) => !joined) ?? { id: paatiId }
  const { linkUrl } = must(await asks(call, circle, appa, 'And who is this?', { withoutJoining: true }))

  const records = async (phone: Played['arjun']) => {
    await phone.taps('answer.record')
    await phone.sees('answer.stop')
    await talks()
    await phone.taps('answer.stop')
    await phone.sees('answer.play-back')
  }
  const tell = `${origin}/threads/${thread.id}/tell`
  await hers.open(tell)
  await records(hers)
  await his.tab.ask('Network.clearBrowserCookies')
  await his.open(linkUrl)
  await his.taps('answer.open')
  await records(his)

  const mediaIds = [await sends(call, PHOTO)]
  const post = must(await createPost(call, { text: 'A swing', mediaIds, circleIds: [circle.id] }))
  await expect.poll(async () => (await takeDown(meera.call, circle, { kind: 'post', id: post.id })).ok).toBe(true)

  for (const [phone, name, address] of [
    [hers, 'Kamala', tell],
    [his, 'Appa', linkUrl],
  ] as const) {
    // Only what stands behind the # differs, so the same address again would open nothing anew.
    await phone.open('about:blank')
    await phone.open(address)
    await phone.sees('answer.still-here')
    expect(await phone.says('answer.still-here')).toContain(IS_STILL_THERE)
    expect(await phone.tab.run('document.body.innerText')).not.toMatch(/child|taken out|parent/u)
    expect(await phone.isThere('answer.send')).toBe(false)
    await phone.tab.run(PLAYS)
    await told(name, 'still has the recording')
    await fitsLargeLetters(phone)
  }

  await local.restartsAfter("update taken_down set lifted_at = now(), lifted_by = 'whoever_did'")
  await hers.open(tell)
  await hers.sees('answer.play-back')
  if (await hers.isThere('answer.ai-yes')) await hers.taps('answer.ai-yes')
  await hers.taps('answer.send')
  await hers.sees('answer.thanks')
  await told('Kamala', 'sends it once the question is back')
}
