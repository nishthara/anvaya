import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BAD, report } from '../support/safety'
import { DELHI, NAME, namedFamily, PUNE } from '../support/named-family'
import { must } from '../support/people'

/** SPEC 22.5: a name that others already read when 0320 ran is one that somebody can report, whatever waits after it. */
vi.setConfig({ testTimeout: 60_000 })
const MIGRATIONS = fileURLToPath(new URL('../../db/migrations', import.meta.url))
let all: Awaited<ReturnType<typeof namedFamily>>
beforeEach(async () => {
  all = await namedFamily()
})
afterEach(() => {
  expect(all.world.problems).toEqual([])
})

/** Takes away what 0320 brought, leaves the rows as the release before it wrote them, and runs it. */
async function migratesNow(): Promise<void> {
  const { db } = all.world
  // Whatever was said of a name or a picture was said of all of it, and named the file.
  const whole = `split_part(looked.content, ' ', array_length(string_to_array(looked.content, ' '), 1))`
  await db.exec(`
    alter table report drop constraint report_by_one;
    update report set by_id = coalesce(by_id, picture_by), content = ${whole}, paths = array(
        select path from person join media on media.id = coalesce(wanted_picture_id, picture_id) where person.id = person_id)
      from safety_check looked where looked.id = check_id and person_id is not null;
    delete from admin_case where closes_nothing;
    delete from admin_case where part = 'picture' and exists (
      select 1 from admin_case other where other.thing_id = admin_case.thing_id and other.part = 'name');
    update admin_case set content = ${whole}
      from safety_check looked where looked.thing_id = admin_case.thing_id and looked.person_id is not null;
    drop function name_is_shown() cascade;
    drop function name_is_gone() cascade;
    drop function picture_is_gone() cascade;
    alter table safety_check drop column shown_content;
    alter table admin_case drop column whole, drop column answered_for, drop column part,
      drop column name_beside, drop column no_to_names, drop column stood_there, drop column stays_closed, drop column closes_nothing;
    alter table report drop column picture_by cascade, drop column heard, drop column before_yes;
    update safety_check set content = split_part(content, ' ', array_length(string_to_array(content, ' '), 1))
     where person_id is not null and content like '% %';`)
  const file = (await readdir(MIGRATIONS)).find((name) => name.startsWith('0320'))
  await db.exec(await readFile(join(MIGRATIONS, file ?? ''), 'utf8'))
}
const waits = async (how: string) => {
  if (how === 'looked at') all.world.safety.broken.add('look')
  await all.is({ name: how === 'held' ? `Something ${BAD}` : 'Arjun R' })
}

it.each(['held', 'looked at'])('a threat in it reaches an admin while a newer one is %s', async (how) => {
  await all.is({})
  await waits(how)
  await migratesNow()
  await all.says(all.suresh, 'threats')
  expect((await all.cases()).map((one) => [one.about, one.othersCanSee])).toEqual([['threats', true]])
  await all.decides('closed')
  expect([await all.reads(), await all.cases()]).toEqual(['?', []])
})

it('so does one in the name of a circle', async () => {
  const { circle, arjun, meera, lakshmi, world } = all
  must(await arjun.call('changeCircle', { circleId: circle.id, name: `Something ${BAD}` }))
  await all.settle()
  await migratesNow()
  must(await report(meera.call, { kind: 'circle', id: circle.id }, 'threats'))
  await world.settle()
  expect((await all.cases()).map((one) => [one.kind, one.about, one.othersCanSee])).toEqual([
    ['circle', 'threats', true],
  ])
  expect(lakshmi.id).not.toBe(arjun.id)
})

it('a name that was closed stays closed, and nobody is said to see it', async () => {
  await all.is({})
  await all.says(all.suresh, 'threats')
  await all.says(all.kavya, 'other')
  await migratesNow()
  const { rows } = await all.world.db.query('select shown_content from safety_check where person_id = $1', [
    all.arjun.id,
  ])
  expect([await all.reads(), rows]).toEqual(['?', [{ shown_content: null }]])
})

describe.each(['intimate', 'child_sexual'] as const)('what was said of a picture before: %s', (what) => {
  let pictureId: string
  /** One person was not enough then. That it is about a child reaches the admins once anybody says anything more. */
  const isHeard = what === 'child_sexual' ? 1 : 0
  beforeEach(async () => {
    pictureId = await all.picture('the garden')
    await all.is({ pictureId })
    await all.says(all.suresh, what)
  })

  it('stays with it when two had said so, whatever comes beside it, until an admin says yes', async () => {
    await all.says(all.kavya, what)
    await migratesNow()
    expect(await all.reads()).toBe('?')
    for (const city of [PUNE, DELHI]) {
      await all.is({ pictureId, city })
      expect([await all.reads(), (await all.cases()).map(({ about }) => about)]).toEqual(['?', [what]])
    }
    for (const { id } of await all.cases()) await all.decides('open', id)
    expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
  })

  it('is one of two when a second person says so after a new city', async () => {
    await migratesNow()
    await all.is({ pictureId, city: PUNE })
    expect([await all.reads(), await all.cases()]).toEqual([NAME, []])
    await all.says(all.kavya, 'other')
    expect([await all.reads(), (await all.cases()).map(({ about }) => about)]).toEqual(['?', [what]])
  })

  it('is said by the same one person still', async () => {
    await migratesNow()
    await all.is({ pictureId, city: PUNE })
    await all.says(all.suresh, 'other')
    expect([await all.reads(), (await all.cases()).length]).toEqual([NAME, isHeard])
  })

  it('goes with the picture', async () => {
    await all.says(all.kavya, what)
    await migratesNow()
    await all.is({ pictureId: await all.picture('the river') })
    expect((await all.cases()).map(({ why }) => why)).toEqual(what === 'intimate' ? [] : ['child'])
  })
})

describe.each([
  ['child_sexual', 'child_sexual'],
  ['child_sexual', 'other'],
  ['intimate', 'intimate'],
  ['intimate', 'threats'],
] as const)('an answer from before about a picture: %s and %s', (one, other) => {
  let pictureId: string
  beforeEach(async () => {
    pictureId = await all.picture('the garden')
    await all.is({ pictureId })
    await all.says(all.suresh, one)
    await all.says(all.kavya, other)
  })

  it.each([
    ['open', NAME],
    ['closed', '?'],
  ] as const)('holds whatever comes beside it, and nobody is asked again: %s', async (decision, reads) => {
    for (const { id } of await all.cases()) await all.decides(decision, id)
    await migratesNow()
    for (const city of [PUNE, DELHI]) {
      await all.is({ pictureId, city })
      expect([await all.reads(), await all.cases()]).toEqual([reads, []])
    }
  })

  it('a yes counts for the name as well, for as long as all is as it was', async () => {
    for (const { id } of await all.cases()) await all.decides('open', id)
    await migratesNow()
    await all.says(all.suresh, 'other')
    await all.says(all.kavya, 'other')
    expect(await all.reads()).toBe(NAME)
  })

  it('a no ends with a yes', async () => {
    for (const { id } of await all.cases()) await all.decides('closed', id)
    await migratesNow()
    await all.asks()
    await all.decides('open')
    expect(await all.reads()).toBe(NAME)
  })
})
