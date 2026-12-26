import { cp, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { migrate } from '../support/migrate'
import { temporaryFolders } from '../support/temporary'

const MIGRATIONS = fileURLToPath(new URL('../../db/migrations', import.meta.url))
const OURS = '0230'
const newFolder = temporaryFolders()
const id = (last: number) => `00000000-0000-4000-8000-${String(last).padStart(12, '0')}`
const MEERA = id(1)
const ARJUN = id(2)
const RAVI = id(3)
const HOME = id(4)
const KAVYA = id(5)

/** SPEC 30.22 */
it('a yes from before is good for whoever is there, and for nobody who comes after', async () => {
  const names = (await readdir(MIGRATIONS)).filter((name) => name.endsWith('.sql')).toSorted()
  const ours = names.filter((name) => name.startsWith(OURS))
  expect(ours).toHaveLength(1)
  const folder = await newFolder()
  for (const name of names.filter((one) => !ours.includes(one))) await cp(join(MIGRATIONS, name), join(folder, name))
  const db = await migrate(folder)
  await db.exec(`
    insert into person (id, name, language) values ('${MEERA}', 'Meera', 'en-IN'), ('${ARJUN}', 'Arjun', 'en-IN'), ('${RAVI}', 'Ravi', 'en-IN');
    insert into circle (id, name) values ('${HOME}', 'Family');
    insert into circle_member (circle_id, person_id, role) values ('${HOME}', '${MEERA}', 'core'), ('${HOME}', '${ARJUN}', 'member');
    insert into child (id, circle_id, name, age_band) values ('${KAVYA}', '${HOME}', 'Kavya', '4-6');
    insert into guardian (child_id, person_id, agreed_at) values ('${KAVYA}', '${MEERA}', now());
    insert into child_circle (child_id, circle_id, person_id) values ('${KAVYA}', '${HOME}', '${MEERA}');`)
  for (const name of ours) await db.exec(await readFile(join(MIGRATIONS, name), 'utf8'))
  await db.exec(`insert into circle_member (circle_id, person_id, role) values ('${HOME}', '${RAVI}', 'member')`)
  const { rows } = await db.query(
    `select person_id from child_shown join circle_member using (circle_id, person_id, coming_id) where is_yes order by 1`,
  )
  expect(rows).toEqual([MEERA, ARJUN].map((person_id) => ({ person_id })))
})
