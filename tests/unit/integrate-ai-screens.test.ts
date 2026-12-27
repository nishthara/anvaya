import { describe, expect, it } from 'vitest'
import { chooseAsker } from '../../scripts/integrate/ai/asker'
import { nextOf } from '../../scripts/integrate/ai/progress'
import { askRound, newState } from '../../scripts/integrate/ai/round'
import { settings } from '../../scripts/integrate/ai/settings'
import { ASK, BUTTON, JOINING, LISTEN, MAIN, MORE, SIGN_UP, STUB, app, names } from '../support/integrate-ai-design'
import { standInOllama } from '../support/stand-in-ollama'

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
