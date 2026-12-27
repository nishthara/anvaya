import { describe, expect, it } from 'vitest'
import { chooseAsker } from '../../scripts/integrate/ai/asker'
import { nextOf, settle } from '../../scripts/integrate/ai/progress'
import { keptOf, recordIn, recordOfScreens } from '../../scripts/integrate/ai/record'
import { askRound, newState } from '../../scripts/integrate/ai/round'
import { settings } from '../../scripts/integrate/ai/settings'
import { planOf } from '../support/integrate-ai-plan'
import { standInOllama } from '../support/stand-in-ollama'

const [SIGN_UP, ASK, LISTEN, STUB, BUTTON, MAIN] = [
  'web/src/screens/home/SignUpScreen.tsx',
  'web/src/screens/ask/AskScreen.tsx',
  'web/src/screens/listen/ListenScreen.tsx',
  'web/src/screens/later/LaterScreen.tsx',
  'web/src/components/ui/Button.tsx',
  'web/src/main.tsx',
]
const screen = (name: string) => `import { Button } from '../../components/ui/Button'
export const ${name} = () => <Button onClick={() => {}} />
`
const FILES = {
  [ASK]: screen('AskScreen'),
  [LISTEN]: screen('ListenScreen'),
  [SIGN_UP]: screen('SignUpScreen'),
  [STUB]: 'export const LaterScreen = () => <h1>Later</h1>\n',
  [BUTTON]: 'export const Button = (props: object) => <button {...props} />\n',
  [MAIN]: "import { SignUpScreen } from './screens/home/SignUpScreen'\nexport const all = [SignUpScreen]\n",
}
const plain = (hook: string, step: string) =>
  `import { ${hook} } from '../../../web/src/flows'\nexport const Plain = () => <i data-step="${step}">{${hook}()}</i>\n`
/** The plain design, and the flows with their documents. */
const MORE = {
  'docs/FRONTEND.md': `### Rules of thumb for a design

Keep it calm.

### Asking

| Step       | What          |
| ---------- | ------------- |
| \`ask.who\`  | Who is asked  |
| \`say.play\` | It plays      |
`,
  'web/src/flows/hooks.ts': `import { createAsk } from './ask'
import { createGathering } from './gathering'
export const useAsk = () => createAsk()
export const useGathering = () => createGathering()
`,
  'web/src/flows/ask.ts': "export const createAsk = () => call('askQuestion', {})\n",
  'web/src/flows/gathering.ts': "export const createGathering = () => call('seeThread', {})\n",
  'shared/src/contract/stories.ts':
    "  askQuestion: {\n    method: 'POST',\n  },\n  seeThread: {\n    method: 'GET',\n  },\n",
  'web-grey/src/screens/ask.tsx': plain('useAsk', 'ask.who'),
  'web-grey/src/screens/gathering.tsx': plain('useGathering', 'say.play'),
}
const app = (more: { files?: Record<string, string>; flows?: object; changed?: string[] } = {}) =>
  planOf(
    { ...FILES, ...more.files },
    { name: 'app', more: { ...MORE, ...more.flows }, ...(more.changed ? { changed: more.changed } : {}) },
  )
const names = (all: { name: string }[]) => all.map(({ name }) => name)
const JOINING = 'What joins the screens'
const answer = (path: string, line = '// connected') =>
  `=== CHANGE ${path}\n<<<<<<< SEARCH\nexport const\n=======\n${line}\nexport const\n>>>>>>> REPLACE\n=== END\n=== DONE`

function ask(send: typeof fetch, { design, plan } = app(), state = newState(70, 'a'.repeat(40))) {
  const asker = chooseAsker({ keys: { ollama: 'a-made-up-key' }, send, spent: null })
  if (!asker) throw new Error('Nobody to ask')
  return askRound({ asker, state, design, plan })
}
const [first, second, third, last] = [answer(ASK), answer(SIGN_UP), answer(LISTEN), '=== DONE']

describe('how a design is cut up', () => {
  it('has one question for each screen, and one at the end for what joins them', () => {
    const { plan } = app()
    expect(names(plan.parts).sort()).toEqual(
      ['ask/AskScreen', 'home/SignUpScreen', 'listen/ListenScreen', JOINING].sort(),
    )
    expect(names(plan.parts).at(-1)).toBe(JOINING)
    expect(plan.empty).toEqual(['later/LaterScreen'])
  })

  it('gives a part that many screens use to one of them', () => {
    const owners = app().plan.parts.filter(({ owns }) => owns.includes(BUTTON))
    expect(owners).toHaveLength(1)
    expect(app().plan.parts.filter(({ uses }) => uses.includes(BUTTON))).toHaveLength(3)
  })

  it('finds the same screen in the plain design, by the settings where nothing else says so', () => {
    const like = Object.fromEntries(app().plan.parts.map(({ name, example }) => [name, example?.path]))
    expect(like['ask/AskScreen']).toBe('web-grey/src/screens/ask.tsx')
    expect(like['listen/ListenScreen']).toBe('web-grey/src/screens/gathering.tsx')
  })

  it('asks only about what the pull request changes', () => {
    expect(names(app({ changed: [LISTEN] }).plan.parts)).toEqual(['listen/ListenScreen', JOINING])
    expect(app({ changed: [STUB] }).plan.parts).toEqual([])
  })
})

describe('one question', () => {
  it('holds its screen, its flow, its request, its rows and the same screen of the plain design, and no other', async () => {
    const { asked, send } = standInOllama(first, second, third, last)
    await ask(send)
    const about = asked.map(({ body }) => body.messages.map(({ content }) => content).join('\n'))
    const asking = about.find((text) => text.includes(`path="${ASK}"`)) ?? ''
    for (const part of [
      'createAsk',
      'askQuestion',
      '`ask.who`',
      'Keep it calm',
      'web-grey/src/screens/ask.tsx',
      BUTTON,
    ]) {
      expect(asking).toContain(part)
    }
    for (const other of [LISTEN, 'createGathering', 'seeThread', 'say.play']) expect(asking).not.toContain(other)
  })

  it('stays within its letters, and leaves out what is furthest away', async () => {
    const far = { 'web-grey/src/parts/far.tsx': `export const far = '${'x'.repeat(settings.size.promptLetters)}'\n` }
    const near = `import '../parts/far'\n${MORE['web-grey/src/screens/ask.tsx']}`
    const { asked, send } = standInOllama(first, second, third, last)
    await ask(send, app({ flows: { ...far, 'web-grey/src/screens/ask.tsx': near } }))
    expect(asked).toHaveLength(4)
    for (const { body } of asked) {
      const letters = body.messages.reduce((sum, { content }) => sum + content.length, 0)
      expect(letters).toBeLessThanOrEqual(settings.size.promptLetters)
      expect(JSON.stringify(body)).not.toContain('parts/far.tsx"')
    }
  })

  it('may change only its own files, and add new ones beside them', async () => {
    const both = `${first.replace('=== DONE', '')}${answer(LISTEN)}`
    const { send } = standInOllama(both, both)
    const state = await ask(send, app({ changed: [ASK] }))
    expect(state).toMatchObject({ usable: false, changes: {} })
    expect(state.problems.join()).toContain('may not write')
    const added = 'web/src/screens/ask/Sent.tsx'
    const more = first.replace('=== DONE', `=== FILE ${added}\nexport const Sent = () => null\n=== END\n=== DONE`)
    const next = await ask(standInOllama(more, last).send, app({ changed: [ASK] }))
    expect(Object.keys(next.changes).sort()).toEqual([ASK, added])
  })

  it('lets only the last one change what joins them', async () => {
    const joined =
      '=== CHANGE web/src/main.tsx\n<<<<<<< SEARCH\nexport const\n=======\n// joined\nexport const\n>>>>>>> REPLACE\n=== END\n=== DONE'
    const early = await ask(standInOllama(joined, joined).send, app({ changed: [ASK] }))
    expect(early.changes).toEqual({})
    const state = await ask(standInOllama(first, joined).send, app({ changed: [ASK] }))
    expect(state.changes[MAIN]).toContain('// joined')
    for (const folder of ['web/src/flows/a.ts', 'api/src/a.ts', 'shared/src/a.ts', 'web/src/other.tsx']) {
      const evil = `=== FILE ${folder}\nexport const a = 1\n=== END\n=== DONE`
      expect((await ask(standInOllama(first, evil, evil).send, app({ changed: [ASK] }))).changes).toEqual({
        [ASK]: state.changes[ASK],
      })
    }
  })
})

describe('a round', () => {
  it('asks no more than its share, and goes on with the others when one can’t be done', async () => {
    const order = names(app().plan.parts)
    const paths: Record<string, string> = {
      'ask/AskScreen': first,
      'home/SignUpScreen': second,
      'listen/ListenScreen': third,
    }
    const [, two = '', three = ''] = order.map((name) => paths[name] ?? '')
    const { asked, send } = standInOllama('nonsense', 'nonsense', two, three)
    const state = await ask(send)
    expect(asked).toHaveLength(settings.questionsInARound)
    expect(order.map((name) => state.screens[name]?.is)).toEqual(['mend', 'asked', 'asked', undefined])
    // Twice in this run. The third time belongs to the next one.
    expect(nextOf(app().plan.parts, state.screens, { [order[0] ?? '']: 2 })).toBeNull()
    expect(nextOf(app().plan.parts, state.screens, {})?.name).toBe(order[0])
  })

  it('stops when nobody answers, and counts that for no screen', async () => {
    const { asked, send } = standInOllama(new Error('No line'), new Error('No line'))
    const state = await ask(send)
    expect(asked).toHaveLength(2)
    expect(Object.values(state.screens).map(({ tries }) => tries)).toEqual([0])
    expect(state.problems.join()).toContain('No model answered')
  })
})

describe('how far a screen is', () => {
  const progress = (more: object = {}) => ({
    ...{ is: 'asked' as const, tries: 1, mark: 'x', wrote: [ASK], trouble: [], ...more },
  })
  const { parts } = app().plan
  const changes = { [ASK]: '<i data-step="ask.who" />', [LISTEN]: '<i data-step="say.play" />' }
  const stop = 'The flow "x" stopped after 2 steps. It waited for data-step="ask.who" (y), which was not on the page.'
  const both = { 'ask/AskScreen': progress(), 'listen/ListenScreen': progress({ wrote: [LISTEN] }) }

  it('is done when nothing is wrong with it, whatever is wrong with another', () => {
    const lint = ['Rules for code:', LISTEN, '  3:1  error  Too long']
    const { screens } = settle({ changes, screens: both }, lint, parts, FILES)
    expect(screens['ask/AskScreen']?.is).toBe('done')
    expect(screens['listen/ListenScreen']).toMatchObject({ is: 'mend', trouble: [LISTEN, '  3:1  error  Too long'] })
  })

  it('is not held against it that a flow stops before the screens are joined', () => {
    const before = settle({ changes, screens: both }, [stop], parts, FILES)
    expect(before.screens['ask/AskScreen']?.is).toBe('done')
    const joined = { ...both, [JOINING]: progress({ wrote: [] }) }
    const after = settle({ changes, screens: joined }, [stop], parts, FILES)
    expect(after.screens['ask/AskScreen']).toMatchObject({ is: 'mend', trouble: [stop] })
    expect(after.screens['listen/ListenScreen']?.is).toBe('done')
  })

  it('ends after its last try: as it was drawn when its code is wrong, and as far as it came when a flow stops', () => {
    const tries = settings.triesForAScreen.all
    const over = { ...both, 'ask/AskScreen': progress({ tries }), [JOINING]: progress({ wrote: [] }) }
    const wrong = settle({ changes, screens: over }, [`${ASK}(1,1): error TS1: x`], parts, FILES)
    expect(wrong.screens['ask/AskScreen']?.is).toBe('given_up')
    expect(Object.keys(wrong.changes)).toEqual([LISTEN])
    const stopped = settle({ changes, screens: over }, [stop], parts, FILES)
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
