import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import tamil from '../../web-grey/src/copy/languages/ta-IN.json'
import { offeredIn } from '../../scripts/app-words/offered'
import { withMade } from '../../scripts/app-words/plan'
import type { LanguageFile } from '../../web/src/flows/words'
import { temporaryFolders } from '../support/temporary'

const newFolder = temporaryFolders()
const DAY = '2026-12-26'
const NOTHING = { checked: null, sentences: {} }

async function folderWith(byAi: Partial<LanguageFile['byAi']>) {
  const folder = join(await newFolder(), 'languages')
  mkdirSync(folder)
  writeFileSync(
    join(folder, 'hi-IN.json'),
    JSON.stringify({ language: 'hi-IN', byAi: { ...NOTHING, ...byAi }, byPeople: NOTHING }),
  )
  return folder
}

describe('a language is offered', () => {
  it.each<[string, Partial<LanguageFile['byAi']>, string, string[]]>([
    ['not while nobody has read it', {}, '', []],
    ['once a fluent reader has checked it', { checked: DAY }, '', ['hi-IN.json']],
    ['once the owners let it be used unread', { offeredUnread: DAY }, '', ['hi-IN.json']],
    ['to whoever tries it at home', {}, 'yes', ['hi-IN.json']],
    ['not unread to a test that reads English', { offeredUnread: DAY }, 'no', []],
    ['checked also to that test', { checked: DAY }, 'no', ['hi-IN.json']],
  ])('%s', async (_when, byAi, unchecked, expected) => {
    expect(offeredIn(await folderWith(byAi), unchecked)).toEqual(expected)
  })

  it('and none is where there are no files', async () => {
    expect(offeredIn(join(await newFolder(), 'languages'), 'yes')).toEqual([])
  })
})

describe('Tamil', () => {
  it('is offered in every build, and still says that nobody has read it', () => {
    const folder = join(import.meta.dirname, '../../web-grey/src/copy/languages')
    expect(offeredIn(folder, '')).toContain('ta-IN.json')
    expect(tamil.byAi.checked).toBeNull()
    expect(Object.values(tamil.byAi.sentences).filter((one) => !('unread' in one))).toEqual([])
  })

  it('has nothing in it of what only people may translate', () => {
    expect(tamil.byPeople.checked).toBeNull()
    expect(tamil.byPeople).not.toHaveProperty('offeredUnread')
  })
})

it('a new translation keeps the day on which the owners let it be used', () => {
  const file: LanguageFile = { language: 'hi-IN', byAi: { ...NOTHING, offeredUnread: DAY }, byPeople: NOTHING }
  const made = withMade([], file, [])
  expect([made.byAi.offeredUnread, made.byAi.checked]).toEqual([DAY, null])
})
