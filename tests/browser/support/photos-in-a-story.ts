import { expect } from 'vitest'
import { linkTokenIn } from '../../support/browser'
import { allowChild } from '../../support/parents'
import { createChild } from '../../support/children'
import { newPerson, PASSWORD } from '../../support/circles'
import { addSide, asks } from '../../support/gatherings'
import { accepts } from '../../support/invitations'
import { put } from '../../support/local'
import { finishMedia, seeMedia, startMedia } from '../../support/media'
import { must } from '../../support/people'
import type { Call } from '../../../web/src/api/client'
import { readsEverything } from './contrast'
import { arjunAndPaati, fitsLargeLetters, signsInWith } from './family'
import { talks } from './play'
import type { Played } from './two-phones'

/** The page that sends photos with a story comes later. Until then what is said next brings along what its author sent before. */
const BRINGS = `
  create or replace function test_own(whose uuid) returns table (id uuid, place int) language sql as $$
    select media.id, (row_number() over (order by media.created_at, media.id))::int - 1 from media
     where media.owner_id = whose and media.status = 'ready' and media.kind <> 'voice'
       and media.id not in (select media_id from turn_media) $$;
  create or replace function test_has() returns trigger language plpgsql as $$ begin
    new.has_files := exists (select 1 from test_own(new.author_id));
    if new.text = '(nothing)' then new.text := null; end if;
    return new;
  end $$;
  create or replace function test_brought() returns trigger language plpgsql as $$ begin
    insert into turn_media (turn_id, media_id, place) select new.id, id, place from test_own(new.author_id);
    return new;
  end $$;
  create or replace trigger test_has before insert on turn for each row execute function test_has();
  create or replace trigger test_brought after insert on turn for each row execute function test_brought();
  grant execute on all functions in schema public to public;`

const SOON = { timeout: 20_000 }
export const PAINTS = (sky: string, words: string) => `(() => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 480, height: 360 })
  const paint = canvas.getContext('2d')
  paint.fillStyle = '${sky}'
  paint.fillRect(0, 0, 480, 360)
  paint.fillStyle = '#5b3a1e'
  paint.fillRect(110, 120, 14, 200); paint.fillRect(350, 120, 14, 200); paint.fillRect(100, 110, 276, 14)
  paint.fillRect(200, 124, 4, 130); paint.fillRect(270, 124, 4, 130); paint.fillRect(190, 252, 94, 12)
  paint.font = '28px sans-serif'
  paint.fillText('${words}', 120, 60)
  return canvas.toDataURL('image/jpeg').split(',')[1]
})()`
/** A second of a ball that goes by. */
const FILMS = `(async () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 480, height: 360 })
  const paint = canvas.getContext('2d')
  let at = 0
  const draws = setInterval(() => {
    paint.fillStyle = '#d9efd2'
    paint.fillRect(0, 0, 480, 360)
    paint.fillStyle = '#5b3a1e'
    paint.beginPath(); paint.arc((at += 12), 220, 30, 0, 7); paint.fill()
  }, 40)
  const camera = new MediaRecorder(canvas.captureStream(25), { mimeType: 'video/webm' })
  const parts = []
  camera.ondataavailable = ({ data }) => parts.push(data)
  camera.start()
  await new Promise((done) => setTimeout(done, 1200))
  await new Promise((done) => { camera.onstop = done; camera.stop() })
  clearInterval(draws)
  const bytes = new Uint8Array(await new Blob(parts).arrayBuffer())
  return btoa(Array.from(bytes, (one) => String.fromCharCode(one)).join(''))
})()`
/** Pictures that are painted, and films that can be played. */
const PHOTOS = `[...document.querySelectorAll('[data-step="thing.file"]')].filter((one) => one.naturalWidth > 0 || one.videoWidth > 0).length`
const NOT_FOR_MINE = `[...document.querySelectorAll('[data-step="taking.child"]')]`

/** Meera's child is in the circle with Arjun, who runs it, and with Paati. `sends` puts a file into what is said next. */
export async function familyWithFiles(play: Played) {
  const { local, arjun } = play
  const { call, circle, paati } = await arjunAndPaati(play)
  const { id: paatiId } = must(await paati('seeProfile', {}))
  const meera = await newPerson(local, 'Meera')
  const who = { kind: 'new' as const, name: 'Meera', callName: 'Meera', language: 'en-IN' as const }
  const { linkUrl } = must(await call('invite', { circleId: circle.id, who }))
  must(await accepts(meera.call, linkTokenIn(linkUrl ?? '')))
  must(await call('changeMember', { circleId: circle.id, personId: meera.id, role: 'core' }))
  const child = must(await createChild(meera.call, circle))
  must(await allowChild(meera.call, child.id, circle))
  await local.restartsAfter(BRINGS)

  const sends = async (by: Call, made: string, kind: 'picture' | 'video' = 'picture') => {
    const file = Uint8Array.from(Buffer.from(String(await arjun.tab.run(made)), 'base64'))
    const contentType = kind === 'video' ? 'video/webm' : 'image/jpeg'
    const { mediaId, uploadUrl } = must(await startMedia(by, { kind, contentType, bytes: file.length }))
    expect((await put(uploadUrl, file, contentType)).ok).toBe(true)
    must(await finishMedia(by, mediaId))
    await expect.poll(async () => must(await seeMedia(by, mediaId)).status, SOON).toBe('ready')
    return mediaId
  }
  return { call, circle, paati, paatiId, meera, sends }
}

/** Arjun asks with a photo, Paati tells aloud with a photo and a film, and Meera adds one without a word. Meera's child is in the circle too. */
export async function photosInAStory(play: Played): Promise<void> {
  const { origin, arjun, other: hers, told } = play
  const { call, circle, paati, paatiId, meera, sends } = await familyWithFiles(play)
  const reads = async (phone: Played['arjun']) => String(await phone.tab.run('document.body.innerText'))
  const seesPhotos = (phone: Played['arjun'], count: number) =>
    expect.poll(() => phone.tab.run(PHOTOS), SOON).toBe(count)

  await sends(call, PAINTS('#cfe3f5', 'Who is this?'))
  const { thread } = must(await asks(call, circle, { id: paatiId }, 'Who pushed the swing?'))
  await sends(paati, PAINTS('#f6e3b4', 'The swing'))
  await sends(paati, FILMS, 'video')
  const story = `${origin}/threads/${thread.id}`
  await hers.open(`${story}/tell`)
  await hers.sees('answer.record')
  await seesPhotos(hers, 1)
  await told('Kamala', 'sees the photo of the question')
  await fitsLargeLetters(hers)
  await hers.taps('answer.record')
  await hers.sees('answer.stop')
  await talks()
  await hers.taps('answer.stop')
  await hers.sees('answer.play-back')
  if (await hers.isThere('answer.ai-yes')) await hers.taps('answer.ai-yes')
  await hers.taps('answer.send')
  await hers.sees('answer.thanks')

  await arjun.open(story)
  await arjun.taps('listen.yes-its-them')
  await sends(meera.call, PAINTS('#f3d3d3', 'Me too'))
  must(await addSide(meera.call, thread.id, '(nothing)'))
  await arjun.open(story)
  await seesPhotos(arjun, 4)
  await arjun.sees('listen.play')
  await arjun.sees('listen.words')
  expect(await reads(arjun)).not.toContain('Load this page again')
  // Arjun runs the circle, and looks after no child there.
  expect(await arjun.isThere('taking.child')).toBe(false)
  await told('Arjun', 'sees the photos, and hears and reads the story')
  await fitsLargeLetters(arjun)
  await arjun.taps('taking.runs')
  expect(await arjun.says('taking.sure')).toContain('Whoever asked and whoever told it still hear it.')
  await told('Arjun', 'reads what hiding a story does')
  await arjun.taps('taking.no')
  // Paati's own page is open all the while.
  await hers.open(story)
  await seesPhotos(hers, 4)

  // From here on Meera holds that phone.
  await arjun.tab.ask('Network.clearBrowserCookies')
  await signsInWith(arjun, origin, 'meera@example.com', PASSWORD)
  await arjun.open(story)
  // On the question and on the story, and not on what is Meera's own.
  await expect.poll(() => arjun.tab.run(`${NOT_FOR_MINE}.length`), SOON).toBe(2)
  await seesPhotos(arjun, 4)
  await arjun.tab.run(`${NOT_FOR_MINE}[0].click()`)
  expect(await arjun.says('taking.sure')).toContain(
    'The whole question goes. Arjun keeps it, and nobody else finds it. An answer that is there already stays.',
  )
  await arjun.taps('taking.no')
  await expect.poll(() => arjun.tab.run(`${NOT_FOR_MINE}.length`), SOON).toBe(2)
  await arjun.tab.run(`${NOT_FOR_MINE}[1].click()`)
  expect(await arjun.says('taking.sure')).toMatch(
    /The whole answer goes, with the voice\. .+ keeps it, and nobody else finds it, not even whoever asked\./u,
  )
  await told('Meera', 'reads that the whole answer goes')
  await fitsLargeLetters(arjun)
  await arjun.taps('taking.yes')
  await arjun.sees('taking.done')
  expect((await call('seeThread', { threadId: thread.id })).ok).toBe(true)
  expect(JSON.stringify(must(await call('seeThread', { threadId: thread.id })).turns)).not.toContain('"story"')

  await hers.sees('out.line')
  const mine = await hers.says('out.line')
  expect(mine).toContain(`It is not in ${circle.name} any more`)
  expect(mine).toContain('Once they have said yes, it stands here again.')
  expect(mine).not.toMatch(/child|parent|Meera/u)
  await told('Kamala', 'keeps the story, and reads that it is out')
  await fitsLargeLetters(hers)
  await onTheSmallestPhone(hers, told)
  await hers.sees('out.line')
  await hers.taps('out.ask')
  await hers.sees('out.asked')

  await arjun.open(`${origin}/me`)
  await arjun.taps('taken.open')
  expect(await arjun.says('taken.thing')).toMatch(/^A story from /u)
  await told('Meera', 'finds the story in the list')
  await fitsLargeLetters(arjun)
  await arjun.taps('taken.look')
  await arjun.sees('taken.opened')
  await seesPhotos(arjun, 2)
  await arjun.taps('taken.allow')
  await arjun.open(story)
  await seesPhotos(arjun, 4)
  await hers.open(story)
  await seesPhotos(hers, 4)
  expect(await hers.isThere('out.line')).toBe(false)
}

/** Paati's own language, on the smallest phone, which is in dark mode. */
async function onTheSmallestPhone(phone: Played['arjun'], told: Played['told']) {
  await phone.tab.ask('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] })
  await phone.sees('out.line')
  // What nobody has checked yet stays in English there, as what is said about taking out.
  expect(await phone.tab.run('document.documentElement.lang')).toMatch(/^ta/u)
  await fitsLargeLetters(phone)
  await phone.holds(320, 568)
  expect(await phone.tab.run('document.documentElement.scrollWidth')).toBe(320)
  await expect.poll(() => phone.tab.run(PHOTOS), SOON).toBe(4)
  expect((await readsEverything(phone.tab, 'main')).bad).toEqual([])
  await told('Kamala', 'reads it in Tamil on the smallest phone')
  await phone.holds(390, 844)
}
