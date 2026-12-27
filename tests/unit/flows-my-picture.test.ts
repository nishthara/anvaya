import type { MediaId, PersonId } from '@anvaya/shared'
import { expect, it } from 'vitest'
import { createFaces, pictureIn } from '../../web/src/flows/faces'
import { createMyPicture } from '../../web/src/flows/my-picture'
import { createProfile } from '../../web/src/flows/profile'
import { no, scripted, yes } from '../support/flows'

const KEPT = { name: 'Arjun', language: 'en-IN', city: { name: 'Chennai', country: 'IN' }, timeZone: 'Asia/Kolkata' }
const ME = { id: 'arjun', joined: true, ...KEPT, pictureId: null }
const FACE = new File(['a face'], 'me.jpg', { type: 'image/jpeg' })

async function open(answers = {}) {
  const backend = scripted({
    ...{ seeProfile: yes(ME), seeConsents: yes({ items: [], next: null }), updateProfile: yes(ME) },
    ...{ startMedia: yes({ mediaId: 'new', uploadUrl: 'https://files.test' }), finishMedia: yes({ status: 'ready' }) },
    ...answers,
  })
  const profile = createProfile(backend.call)
  await profile.open()
  const flow = createMyPicture({ call: backend.call, put: () => Promise.resolve(true), profile })
  const sent = () => backend.asked.findLast(({ name }) => name === 'updateProfile')?.input
  return { backend, flow, profile, sent }
}

it('keeps a new picture, and everything else as another phone has left it', async () => {
  const { backend, flow, profile, sent } = await open()
  backend.answers.seeProfile = yes({ ...ME, name: 'Arjun R' })
  await flow.choose(FACE)
  expect(sent()).toEqual({ ...KEPT, name: 'Arjun R', pictureId: 'new' })
  expect(flow.now()).toEqual({ is: 'kept' })
  expect(profile.now()).toMatchObject({ me: { name: 'Arjun R' } })
  profile.close()
})

it('takes it away again', async () => {
  const { flow, profile, sent } = await open({ seeProfile: yes({ ...ME, pictureId: 'old' }) })
  await flow.takeAway()
  expect(sent()).toEqual({ ...KEPT, pictureId: null })
  expect(flow.now()).toEqual({ is: 'taken_away' })
  profile.close()
})

it.each([
  ['file_too_big', 'file_too_big'],
  ['storage_full', 'storage_full'],
  ['sign_in_required', 'signed_out'],
  ['internal', 'failed'],
])('says why it was not kept: %s', async (error, why) => {
  const { flow, profile, sent } = await open({ startMedia: no(error) })
  await flow.choose(FACE)
  expect(flow.now()).toEqual({ is: 'refused', why })
  expect(sent()).toBeUndefined()
  profile.close()
})

it('sends nothing that is no picture, and nothing while the name is being saved', async () => {
  const { backend, flow, profile } = await open()
  await flow.choose(new File(['a film'], 'me.mp4', { type: 'video/mp4' }))
  expect(flow.now()).toEqual({ is: 'refused', why: 'file_refused' })
  const saving = profile.save({ name: 'Arjun', language: 'en-IN', cityName: '', country: '' })
  await flow.choose(FACE)
  await saving
  expect(backend.times('startMedia')).toBe(0)
  expect(backend.times('updateProfile')).toBe(1)
  profile.close()
})

const id = 'face' as MediaId
const seen = (url: string) => yes({ status: 'ready', url })

function faces(seeMedia: unknown) {
  const backend = scripted({ seeMedia })
  const joined = new Set<unknown>()
  let turn = 0
  const of = createFaces({
    call: backend.call,
    join: (kept) => {
      joined.add(kept)
      return () => joined.delete(kept)
    },
    turn: () => turn,
  })
  const somebodyElse = () => {
    turn += 1
  }
  return { ...backend, of, joined, somebodyElse }
}

it('asks once for a face that stands in many places, until the last of them is gone', async () => {
  const { of, times, joined } = faces(seen('one'))
  const all = [of(id), of(id), of(id)] as const
  await Promise.all(all.map((face) => face.open()))
  expect(all.map((face) => face.now())).toEqual(all.map(() => ({ is: 'ready', url: 'one' })))
  expect([times('seeMedia'), joined.size]).toEqual([1, 1])
  all[0].close()
  all[1].close()
  expect(joined.size).toBe(1)
  all[2].close()
  expect(joined.size).toBe(0)
  const later = of(id)
  expect(later.now()).toEqual({ is: 'loading' })
  await later.open()
  expect(times('seeMedia')).toBe(2)
  later.close()
})

it('gets one new address when the old one has ended everywhere at once, and again on a later day', async () => {
  const { of, answers, times } = faces(seen('one'))
  const [first, second] = [of(id), of(id)]
  await Promise.all([first.open(), second.open()])
  answers.seeMedia = seen('two')
  await Promise.all([first.broken(), second.broken()])
  expect(second.now()).toEqual({ is: 'ready', url: 'two' })
  expect(times('seeMedia')).toBe(2)
  const third = of(id)
  await third.open()
  answers.seeMedia = seen('three')
  await third.broken()
  expect(first.now()).toEqual({ is: 'ready', url: 'three' })
  for (const face of [first, second, third]) face.close()
})

it('gives somebody else nothing that was loaded before', async () => {
  const { of, somebodyElse } = faces(seen('one'))
  const face = of(id)
  await face.open()
  somebodyElse()
  expect(of(id).now()).toEqual({ is: 'loading' })
  face.close()
})

it('shows no picture of whoever has none, has left, or whose picture is hidden in one of these circles', () => {
  const [ravi, meera] = ['ravi', 'meera'] as PersonId[]
  if (!ravi || !meera) throw new Error('Nobody')
  const members = [
    { id: ravi, pictureId: id },
    { id: meera, pictureId: null },
    { id: meera, pictureId: id },
  ]
  expect(pictureIn(members, ravi)).toBe(id)
  expect(pictureIn(members, meera)).toBeNull()
  expect(pictureIn(members, 'gone' as PersonId)).toBeNull()
  expect(pictureIn(members, null)).toBeNull()
})
