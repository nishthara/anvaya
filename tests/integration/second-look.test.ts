import { afterEach, beforeEach, expect, it } from 'vitest'
import { chooseSecondLook } from '../../api/src/choose-safety'
import { mp4 } from '../support/made/mp4'
import { wav } from '../support/made/wav'
import { sends } from '../support/media'
import { must } from '../support/people'
import { mark, NOT_FOUND, picturePost, postOf, report, safeFamily, takeBackReport } from '../support/safety'
import type { Checked, SafeFamily } from '../support/safety'
import { deletePost, seePost, writes } from '../support/timelines'

const DOUBT = mark('violence', 0.5)
const VOICE = { kind: 'voice', contentType: 'audio/wav' } as const

let family: SafeFamily
beforeEach(async () => {
  family = await safeFamily({ hasSecondLook: true })
})
afterEach(() => {
  expect(family.world.problems).toEqual([])
})
const passes = () => family.world.safety.asked.map(({ pass }) => pass)
const shares = (text: string) => writes(family.arjun.call, text, [family.circle])
const checkOf = async (id: string) => (must(await seePost(family.arjun.call, id)) as Checked).check
const spentBy = async (id: string) => {
  const { rows } = await family.world.db.query<{ paise: number }>(
    'select paise from safety_spending where person_id = $1',
    [id],
  )
  return rows[0]?.paise ?? 0
}
const nextTry = async () => {
  await family.world.db.query(`update safety_check set next_try_at = now() where next_try_at < 'infinity'`)
  await family.world.tick()
}

it('nobody who shares waits for the second look, and until it has ended only they see it', async () => {
  const { world, meera } = family
  let letGo: (() => void) | undefined
  const held = new Promise<void>((resolve) => {
    letGo = resolve
  })
  const { judge } = world.safety
  world.safety.judge = async (part, doubts) => {
    await held
    return judge(part, doubts)
  }
  // It would wait for a minute, if it waited for that.
  const id = await shares(`Appa in the war ${DOUBT}`)
  expect(await checkOf(id)).toMatchObject({ status: 'checking' })
  expect(await seePost(meera.call, id)).toEqual(NOT_FOUND)
  letGo?.()
  await world.settle()
  must(await seePost(meera.call, id))
})

it('what was answered is never paid again: not for the same words, nor after another model failed', async () => {
  const { world, arjun, meera } = family
  world.safety.broken.add('challenge')
  const id = await shares(`Appa in the war ${DOUBT}`)
  await world.settle()
  expect(await checkOf(id)).toMatchObject({ status: 'waiting' })
  world.safety.broken.clear()
  await nextTry()
  must(await seePost(meera.call, id))
  expect(passes()).toEqual(['look', 'judge', 'challenge', 'challenge'])
  const { lookAtWords, judge, challenge } = world.safety.prices
  expect(await spentBy(arjun.id)).toBe(lookAtWords + judge + challenge)
  const again = await shares(`Appa in the war ${DOUBT}`)
  await world.settle()
  must(await seePost(meera.call, again))
  expect(passes()).toHaveLength(4)
})

it('without enough money for it, a doubt waits closed', async () => {
  family = await safeFamily({ hasSecondLook: true, safetyPersonDailyPaise: 5 })
  const id = await shares(DOUBT)
  await family.world.settle()
  expect(await checkOf(id)).toMatchObject({ status: 'waiting' })
  expect(await seePost(family.meera.call, id)).toEqual(NOT_FOUND)
  expect(passes()).toEqual(['look'])
})

it('what waited since nobody could look twice opens once somebody can, but no sound is paid again', async () => {
  family = await safeFamily()
  const { world, arjun, meera, circle } = family
  const words = await shares(DOUBT)
  world.safety.hears = `The war ${DOUBT}`
  const voice = await writes(arjun.call, 'Listen', [circle], {
    mediaIds: [await sends(world, arjun.call, wav(5), VOICE)],
  })
  await world.settle()
  await nextTry()
  for (const id of [words, voice]) expect(await checkOf(id)).toMatchObject({ status: 'held', about: 'violence' })
  world.change({ hasSecondLook: true })
  await world.tick()
  await world.tick()
  must(await seePost(meera.call, words))
  expect(await seePost(meera.call, voice)).toEqual(NOT_FOUND)
  expect(passes().filter((pass) => pass === 'listen')).toHaveLength(1)
  expect(passes().filter((pass) => pass === 'judge')).toHaveLength(1)
})

it('a doubt about what is said is written down once, and those words go afterwards', async () => {
  const { world, arjun, meera, circle } = family
  world.safety.hears = `The war ${DOUBT}`
  const mediaIds = [await sends(world, arjun.call, wav(5), VOICE)]
  const id = await writes(arjun.call, 'Hello', [circle], { mediaIds })
  await world.settle()
  must(await seePost(meera.call, id))
  expect(passes()).toEqual(['look', 'listen', 'look', 'judge', 'challenge'])
  expect((await world.db.query('select 1 from safety_look where heard is not null')).rows).toEqual([])
})

it('only the still that is in doubt is looked at again, and the rest of the film comes after it', async () => {
  const { world, arjun, meera, circle } = family
  world.copies.film = ['a garden', `a parade ${DOUBT}`, 'the sea']
  const mediaIds = [await sends(world, arjun.call, mp4({ brand: 'isom' }), { kind: 'video', contentType: 'video/mp4' })]
  const id = await writes(arjun.call, 'Hello', [circle], { mediaIds })
  await world.settle()
  must(await seePost(meera.call, id))
  expect(passes()).toEqual(['look', 'look', 'look', 'judge', 'challenge', 'look', 'listen', 'look'])
})

it('anything reported as sexual with a child goes to no other model, whatever else was said', async () => {
  const { world, arjun, meera, appa } = family
  const { postId } = await picturePost(family, 'the sea')
  await world.settle()
  const before = passes().length
  must(await report(meera.call, postOf(postId), 'child_sexual'))
  must(await report(appa.call, { kind: 'person', id: arjun.id }, 'child_sexual'))
  must(await report(meera.call, { kind: 'person', id: arjun.id }))
  await world.settle()
  await nextTry()
  expect(passes().slice(before)).not.toContain('judge')
  expect(await seePost(appa.call, postId)).toEqual(NOT_FOUND)
})

it('whoever reports pays for the second look, and never its author', async () => {
  const { world, arjun, meera } = family
  const id = await shares('We sold the house')
  await world.settle()
  const before = await spentBy(arjun.id)
  must(await report(meera.call, postOf(id), 'intimate'))
  await world.settle()
  const { judge, challenge } = world.safety.prices
  expect(await spentBy(arjun.id)).toBe(before)
  expect(await spentBy(meera.id)).toBe(judge + challenge)
})

it('what the models said before anybody reported it does not count, and they hear that somebody did', async () => {
  const { world, meera, appa } = family
  const id = await shares(`In bed all week ${DOUBT}`)
  await world.settle()
  must(await seePost(appa.call, id))
  must(await report(meera.call, postOf(id), 'intimate'))
  await world.settle()
  expect(passes()).toEqual(['look', 'judge', 'challenge', 'judge', 'challenge'])
  must(await seePost(appa.call, id))
})

it('when no model gives a usable answer, words stay closed until the report is taken back', async () => {
  const { world, arjun, meera, appa } = family
  world.safety.answers.judge = 'nonsense'
  const id = await shares('We sold the house')
  await world.settle()
  const last = must(await report(meera.call, postOf(id), 'intimate'))
  await world.settle()
  for (let tries = 0; tries < 6; tries += 1) await nextTry()
  expect(must(await seePost(arjun.call, id))).toMatchObject({ check: { status: 'held' } })
  expect(passes().filter((pass) => pass === 'judge')).toHaveLength(5)
  must(await takeBackReport(meera.call, last.id))
  must(await seePost(appa.call, id))
})

it('a file that somebody reported as of a child is looked at strictly elsewhere, and by no other model', async () => {
  const { world, arjun, meera, appa } = family
  const slight = `the lake ${mark('child_sexual', 0.03)}`
  const { postId } = await picturePost(family, slight)
  const { postId: copy } = await picturePost(family, slight)
  await world.settle()
  must(await seePost(appa.call, copy))
  must(await report(meera.call, postOf(postId), 'child_sexual'))
  await world.settle()
  for (let tries = 0; tries < 3; tries += 1) await nextTry()
  expect(await seePost(appa.call, copy)).toEqual(NOT_FOUND)
  must(await seePost(arjun.call, copy))
  expect(passes()).not.toContain('judge')
})

it('why it stays closed is kept for the admins, as words from our list and nothing else', async () => {
  const { world } = family
  await shares(`Appa in the war ${DOUBT} [[challenge:against]]`)
  await world.settle()
  const { rows } = await world.db.query('select reasons from safety_check where post_id is not null')
  expect(rows).toEqual([{ reasons: ['family_life', 'cannot_tell'] }])
  const { rows: looks } = await world.db.query('select * from safety_look')
  expect(JSON.stringify(looks)).not.toContain('Appa')
})

it('what is deleted meanwhile is still looked at twice, because the judge may see a child in it', async () => {
  const { world, arjun } = family
  world.safety.answers.judge = { verdict: 'hold', about: 'child_sexual', reasons: ['cannot_tell'] }
  world.safety.broken.add('judge')
  const id = await shares(DOUBT)
  await world.settle()
  must(await deletePost(arjun.call, id))
  world.safety.broken.clear()
  await world.db.query('update safety_left set next_try_at = now()')
  await world.tick()
  expect((await world.db.query('select 1 from child_case')).rows).toHaveLength(1)
  expect(passes()).not.toContain('challenge')
})

it('is off unless a setting names who looks', () => {
  const nobody = () => Promise.reject(new Error('No test may ask anybody'))
  expect(chooseSecondLook({}, nobody)).toBeNull()
  expect(chooseSecondLook({ SAFETY_SECOND_LOOK: '', SARVAM_API_KEY: 'x' }, nobody)).toBeNull()
  expect(chooseSecondLook({ SAFETY_SECOND_LOOK: 'sarvam', SARVAM_API_KEY: 'x' }, nobody)?.prices.judge).toBeGreaterThan(
    0,
  )
  expect(() => chooseSecondLook({ SAFETY_SECOND_LOOK: 'sarvam' }, nobody)).toThrow('SARVAM_API_KEY')
  expect(() => chooseSecondLook({ SAFETY_SECOND_LOOK: 'ollama' }, nobody)).toThrow('SAFETY_SECOND_LOOK=ollama')
})
