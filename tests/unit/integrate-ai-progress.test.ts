import { describe, expect, it } from 'vitest'
import { leftOf, nextOf, settle } from '../../scripts/integrate/ai/progress'
import { keptOf, recordIn, recordOfScreens } from '../../scripts/integrate/ai/record'
import { settings } from '../../scripts/integrate/ai/settings'
import { readTried } from '../../scripts/integrate/ai/tried'
import { ASK, BUTTON, FILES, JOINING, LISTEN, MAIN, SIGN_UP, app, names, screen } from '../support/integrate-ai-design'

describe('how far a screen is', () => {
  const progress = (more: object = {}) => ({
    ...{ is: 'asked' as const, tries: 1, mark: 'x', wrote: [ASK], trouble: [], ...more },
  })
  const { parts } = app().plan
  const found = (problems: string[], isChecked = true) => ({ problems, isChecked })
  const changes = { [ASK]: '<i data-step="ask.who" />', [LISTEN]: '<i data-step="say.play" />' }
  const stop = 'The flow "x" stopped after 2 steps. It waited for data-step="ask.who" (y), which was not on the page.'
  const both = { 'ask/AskScreen': progress(), 'listen/ListenScreen': progress({ wrote: [LISTEN] }) }

  it('is done when nothing is wrong with it, whatever is wrong with another', () => {
    const lint = ['Rules for code:', LISTEN, '  3:1  error  Too long']
    const { screens } = settle({ changes, screens: both }, found(lint), parts, FILES)
    expect(screens['ask/AskScreen']?.is).toBe('done')
    expect(screens['listen/ListenScreen']).toMatchObject({ is: 'mend', trouble: [LISTEN, '  3:1  error  Too long'] })
  })

  it('is not held against it that a flow stops before the screens are joined', () => {
    const before = settle({ changes, screens: both }, found([stop]), parts, FILES)
    expect(before.screens['ask/AskScreen']?.is).toBe('done')
    const joined = { ...both, [JOINING]: progress({ wrote: [] }) }
    const after = settle({ changes, screens: joined }, found([stop]), parts, FILES)
    expect(after.screens['ask/AskScreen']).toMatchObject({ is: 'mend', trouble: [stop] })
    expect(after.screens['listen/ListenScreen']?.is).toBe('done')
  })

  it('is still open when the checks gave no result, and costs it no try', () => {
    const joined = { ...both, [JOINING]: progress({ wrote: [] }) }
    const { problems, isChecked } = readTried({ design: 'app', code: '', result: null, errors: null, checked: null })
    const { screens } = settle({ changes, screens: joined }, { problems, isChecked }, parts, FILES)
    expect(screens).toEqual(joined)
    expect(leftOf(parts, screens)).toEqual(names(parts))
    // Only the screen that nobody was asked about yet is still a question.
    expect(nextOf(parts, screens, {})?.name).toBe('home/SignUpScreen')
    expect(recordIn(recordOfScreens(screens, ['x']))?.screens).toEqual(joined)
  })

  it('goes by the file that a line begins with, and not by one it speaks of', () => {
    for (const [one, other] of [
      [ASK, LISTEN],
      [LISTEN, ASK],
    ]) {
      const line = `${String(one)}(1,1): error TS1: Wrong, imported from ${String(other)}.`
      const { screens } = settle({ changes, screens: both }, found([line]), parts, FILES)
      expect(screens['ask/AskScreen']?.is).toBe(one === ASK ? 'mend' : 'done')
      expect(screens['listen/ListenScreen']?.is).toBe(one === ASK ? 'done' : 'mend')
    }
  })

  describe('when its files are taken out', () => {
    const owner = parts.find(({ owns }) => owns.includes(BUTTON))?.name ?? ''
    const [mine, theirs] = owner === 'ask/AskScreen' ? [ASK, LISTEN] : [LISTEN, ASK]
    const other = theirs === ASK ? 'ask/AskScreen' : 'listen/ListenScreen'
    const shared = { [mine]: FILES[mine] ?? '', [theirs]: FILES[theirs] ?? '', [BUTTON]: '// more props' }
    const having = (tries: number) => ({
      [owner]: progress({ wrote: [mine, BUTTON] }),
      [other]: progress({ wrote: [theirs], tries }),
    })
    const end = (path: string, tries = 1) =>
      settle({ changes: shared, screens: having(tries) }, found([`${path}(1,1): error TS1: x`]), parts, FILES, {
        isEnd: true,
      })

    it('a part stays that another screen uses, when nothing is wrong with the part', () => {
      const { screens, changes: left } = end(mine)
      expect(Object.keys(left).sort()).toEqual([theirs, BUTTON].sort())
      expect(screens[owner]).toMatchObject({ is: 'mend', wrote: [BUTTON] })
      expect(screens[other]?.is).toBe('done')
    })

    it('whoever uses a part that goes is open again', () => {
      const { screens, changes: left } = end(BUTTON)
      expect(Object.keys(left)).toEqual([theirs])
      expect(screens[other]).toMatchObject({ is: 'mend', wrote: [theirs], trouble: [expect.stringContaining(BUTTON)] })
    })

    it('and goes too when it has no try left', () => {
      const { screens, changes: left } = end(BUTTON, settings.triesForAScreen.all)
      expect(left).toEqual({})
      expect(screens[other]).toMatchObject({ is: 'given_up', wrote: [] })
    })
  })

  it('ends after its last try: as it was drawn when its code is wrong, and as far as it came when a flow stops', () => {
    const tries = settings.triesForAScreen.all
    const over = { ...both, 'ask/AskScreen': progress({ tries }), [JOINING]: progress({ wrote: [] }) }
    const wrong = settle({ changes, screens: over }, found([`${ASK}(1,1): error TS1: x`]), parts, FILES)
    expect(wrong.screens['ask/AskScreen']?.is).toBe('given_up')
    expect(Object.keys(wrong.changes)).toEqual([LISTEN])
    const stopped = settle({ changes, screens: over }, found([stop]), parts, FILES)
    expect(stopped.screens['ask/AskScreen']?.is).toBe('given_up')
    expect(Object.keys(stopped.changes)).toEqual([ASK, LISTEN])
  })
})

describe('what the next run goes on from', () => {
  const { design, plan } = app()
  const screens = Object.fromEntries(
    plan.parts.map(({ name, mark, owns }) => [
      name,
      { is: 'done' as const, tries: 1, mark, wrote: owns.slice(0, 1), trouble: [] },
    ]),
  )
  const changes = { [ASK]: 'a', [LISTEN]: 'b', [SIGN_UP]: 'c', [MAIN]: 'd' }

  it('is one line in our commit, and nothing else is one', () => {
    expect(recordIn(`Connect\n\n${recordOfScreens(screens, ['x'])}\n`)).toEqual({ left: ['x'], screens })
    for (const other of ['Connect', 'Progress: []', 'Progress: {"left":[1],"screens":{}}']) {
      expect(recordIn(other)).toBeNull()
    }
    expect(recordIn('Progress: {"left":[],"screens":{"a":{"is":"fine"}}}')).toEqual({ left: [], screens: {} })
  })

  it('is every screen, when nothing changed', () => {
    expect(keptOf({ screens, changes }, plan.parts, design.files)).toEqual({ screens, changes })
  })

  it('is every screen but one that was drawn anew', () => {
    const now = app({ files: { [LISTEN]: `${screen('ListenScreen')}// new\n` } })
    const kept = keptOf({ screens, changes }, now.plan.parts, now.design.files)
    expect(Object.keys(kept.changes)).not.toContain(LISTEN)
    expect(Object.keys(kept.screens)).toHaveLength(3)
  })

  it('and but one whose flow is another by now', () => {
    const flows = { 'web/src/flows/ask.ts': "export const createAsk = () => call('askQuestion', { a: 1 })\n" }
    const now = app({ flows })
    expect(Object.keys(keptOf({ screens, changes }, now.plan.parts, now.design.files).screens)).not.toContain(
      'ask/AskScreen',
    )
  })
})
