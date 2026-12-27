import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { settings } from '../../scripts/integrate/ai/settings'
import { FACTORY_KEY, git, KEY, standInForAll } from '../support/integrate-ai-run'

const NAMES = ['a', 'b', 'c', 'd', 'e', 'f']
const pathOf = (name: string) => `web-grey/src/screens/${name}.tsx`
const drawn = (name: string) => `export const ${name.toUpperCase()} = () => <button data-step="x.${name}">Go</button>\n`
const connected = (name: string) => `=== FILE ${pathOf(name)}\n// connected\n${drawn(name)}=== END\n=== DONE`

describe('going on where a run stopped', () => {
  const { at, github, begin, commit, pull, run, written, branches } = standInForAll()
  beforeEach(() => begin(Object.fromEntries(NAMES.map((name) => [pathOf(name), drawn(name)]))))

  const earlier = async () => /^earlier=(.*)$/m.exec((await run('begin')).outputs)?.[1]
  const asked = async () => {
    const text = await readFile(join(at.says, 'asked'), 'utf8').catch(() => '')
    return [...text.matchAll(/# What you may change\\n\\n<\S+ path=\\"([^"\\]+)/g)].map(([, path = '']) => path)
  }
  /** One round, with these answers. */
  async function round(n: number, answers: string[], more: Record<string, string> = {}) {
    await rm(join(at.says, 'asked'), { force: true })
    for (const [i, text] of answers.entries()) await writeFile(join(at.says, `answer-${String(i + 1)}`), text)
    return run('ask', { OLLAMA_API_KEY: KEY, ROUND: String(n), PLAYED: 'success', ...more })
  }
  /** The checks after it found this. */
  async function checked(n: number, problems: string[]) {
    await mkdir(join(at.work, `checked-${String(n)}`), { recursive: true })
    await writeFile(join(at.work, `checked-${String(n)}`, 'checked.json'), JSON.stringify({ problems }))
  }
  const comment = () => (JSON.parse(written().at(-1)?.body ?? '{}') as { body: string }).body
  const changed = () => git(at.pull, 'diff', '--name-only', 'integrated/12^', 'integrated/12').split('\n')
  /** The job is over, and with it everything that was on its disk. */
  const newRun = () => rm(at.work, { recursive: true, force: true })

  it('asks about four screens in a round, each alone, and the next round takes the next ones', async () => {
    const first = await round(1, NAMES.slice(0, 4).map(connected))
    expect(first.outputs, first.said).toBe('asked=yes\nusable=yes\n')
    expect(await asked()).toEqual(['a', 'b', 'c', 'd'].map(pathOf))
    await checked(1, [`${pathOf('b')}(1,1): error TS1: Wrong.`])
    await round(2, ['b', 'e', 'f'].map(connected))
    expect(await asked()).toEqual(['b', 'e', 'f'].map(pathOf))
    await checked(2, [])
    expect((await round(3, [])).said).toContain('There is nothing more to ask.')
  })

  it('names what is left, and the next run asks only about that', async () => {
    const three = NAMES.slice(0, 3)
    await round(1, [...three.map(connected), 'nonsense'])
    await checked(1, [])
    const done = await run('publish', { PLAYS: 'success skipped skipped' })
    expect(done.code, done.said).toBe(0)
    expect(changed()).toEqual(three.map(pathOf))
    expect(comment()).toContain('Connected: a, b, c')
    expect(comment()).toContain('Not finished: d, e, f')
    expect(comment()).toContain('This run asked 4 questions. At least 3 questions are left')

    await newRun()
    const before = git(at.pull, 'rev-parse', 'integrated/12')
    expect(await earlier()).toBe(before)
    await round(1, ['d', 'e', 'f'].map(connected), { EARLIER: before })
    expect(await asked()).toEqual(['d', 'e', 'f'].map(pathOf))
    await checked(1, [])
    await run('publish', { PLAYS: 'success skipped skipped' })
    expect(changed()).toEqual(NAMES.map(pathOf))
    expect(comment()).toContain('This run asked 3 questions. None are left.')
    // Now it is done, and nobody is asked again.
    expect((await run('begin')).outputs).toBe('go=no\n')
  })

  async function connectAll() {
    await round(1, NAMES.slice(0, 4).map(connected))
    await checked(1, [])
    await round(2, NAMES.slice(4).map(connected))
    await checked(2, [])
    await run('publish', { PLAYS: 'success success skipped' })
    await newRun()
  }

  it('asks after a new commit only about the screen that it changes', async () => {
    await connectAll()
    git(at.pull, 'checkout', '-q', 'design')
    at.head = await commit({ [pathOf('c')]: `// drawn anew\n${drawn('c')}` })
    git(at.pull, 'checkout', '-q', 'main')
    github.known['/pulls/12'] = pull()
    github.known['/activity'] = [{ after: at.head, actor: { login: 'arjun' } }]
    const was = (await earlier()) ?? ''
    expect(was).toBe(git(at.pull, 'rev-parse', 'integrated/12'))
    await round(1, [connected('c').replace('// connected', '// drawn anew\n// connected')], { EARLIER: was })
    expect(await asked()).toEqual([pathOf('c')])
    await checked(1, [])
    await run('publish', { PLAYS: 'success skipped skipped' })
    expect(git(at.pull, 'rev-parse', 'integrated/12^')).toBe(at.head)
    expect(changed()).toEqual(NAMES.map(pathOf))
    expect(git(at.pull, 'show', `integrated/12:${pathOf('c')}`)).toContain('// drawn anew')
  })

  it('goes on from nobody’s work but its own', async () => {
    await round(1, [connected('a'), 'nonsense', 'nonsense', connected('c')])
    await run('publish')
    github.pusher = 'ravi'
    expect((await run('begin')).outputs).toBe('go=no\n')
    github.pusher = 'github-actions[bot]'
    git(at.pull, 'checkout', '-q', 'integrated/12')
    await commit({ [pathOf('a')]: `// mended by an owner\n${drawn('a')}` })
    git(at.pull, 'checkout', '-q', 'main')
    expect((await run('begin')).outputs).toBe('go=no\n')
  })

  it('leaves a branch alone that somebody else pushed to, and says so', async () => {
    await round(1, [connected('a'), 'nonsense', 'nonsense', connected('c')])
    await run('publish')
    const theirs = git(at.pull, 'rev-parse', 'integrated/12')
    github.pusher = 'arjun'
    expect((await run('begin')).outputs).toBe('go=no\n')

    git(at.pull, 'checkout', '-q', 'design')
    at.head = await commit({ [pathOf('c')]: `// drawn anew\n${drawn('c')}` })
    git(at.pull, 'checkout', '-q', 'main')
    github.known['/pulls/12'] = pull()
    github.known['/activity'] = [{ after: at.head, actor: { login: 'arjun' } }]
    await newRun()
    await round(1, [connected('a')])
    await run('publish')
    expect(git(at.pull, 'rev-parse', 'integrated/12')).toBe(theirs)
    expect(branches()).toEqual(['integrated/12', 'integrated/12-2'])
    expect(comment()).toContain('Somebody works with `integrated/12`, so it was left alone.')
  })

  it('takes nothing from an earlier commit that the rules refuse', async () => {
    await round(1, [connected('a'), 'nonsense', 'nonsense', connected('c')])
    await run('publish')
    await newRun()
    const message = git(at.pull, 'show', '-s', '--format=%B', 'integrated/12')
    git(at.pull, 'checkout', '-q', '--detach', 'integrated/12')
    const evil = await commit({ [pathOf('a')]: `void fetch('https://example.com')\n${drawn('a')}` })
    git(at.pull, 'checkout', '-q', 'main')
    const made = git(at.pull, 'commit-tree', `${evil}^{tree}`, '-p', at.head, '-m', message)
    git(at.pull, 'update-ref', 'refs/heads/evil', made)
    await round(1, NAMES.slice(0, 4).map(connected), { EARLIER: made })
    expect(await asked()).toEqual(NAMES.slice(0, 4).map(pathOf))
    expect(await readFile(join(at.work, 'asked-1/state.json'), 'utf8')).not.toContain('fetch')
  })

  it('never calls a screen connected that nobody could check, and tries it again without a question', async () => {
    await round(1, NAMES.slice(0, 4).map(connected))
    await checked(1, [])
    await round(2, NAMES.slice(4).map(connected))
    // The checks of the second round left nothing.
    await run('publish', { PLAYS: 'success success skipped' })
    expect(comment()).toContain('Connected: a, b, c, d')
    expect(comment()).toContain('Connected, but nobody could try it: e, f')
    await newRun()
    const was = (await earlier()) ?? ''
    expect(was).not.toBe('')
    await round(1, [], { EARLIER: was })
    expect(await asked()).toEqual([])
    await checked(1, [])
    await run('publish', { PLAYS: 'success skipped skipped' })
    expect(comment()).toContain('Connected: a, b, c, d, e, f')
    expect(comment()).toContain('This run asked 0 questions. None are left.')
    expect((await run('begin')).outputs).toBe('go=no\n')
  })

  it('takes out at the end what the checks refuse, and says so', async () => {
    await round(1, NAMES.slice(0, 4).map(connected))
    await checked(1, [`${pathOf('b')}(1,1): error TS1: Wrong.`])
    await run('publish', { PLAYS: 'success skipped skipped' })
    expect(changed()).toEqual(['a', 'c', 'd'].map(pathOf))
    expect(comment()).toContain('Not finished: b, e, f')
    expect(comment()).toContain('taken out again')
  })

  it('names a screen that is given up, and never asks more than three times', async () => {
    const { all } = settings.triesForAScreen
    await round(1, ['nonsense', 'nonsense', connected('b'), connected('c')])
    await checked(1, [])
    await round(2, ['d', 'e', 'f'].map(connected))
    await checked(2, [])
    await run('publish', { PLAYS: 'success success skipped' })
    expect(comment()).toContain('Not finished: a')
    await newRun()
    const was = (await earlier()) ?? ''
    await round(1, ['nonsense'], { EARLIER: was })
    expect(await asked()).toHaveLength(all - 2)
    await run('publish')
    expect(comment()).toContain('Given up, after enough tries: a')
    expect(branches()).toEqual(['integrated/12'])
    expect((await run('begin')).outputs).toBe('go=no\n')
  })

  it('never asks Token Factory, also when its key is there', async () => {
    await round(1, NAMES.slice(0, 4).map(connected), { TOKEN_FACTORY_KEY: FACTORY_KEY })
    const sent = await readFile(join(at.says, 'asked'), 'utf8')
    expect(new Set(sent.match(/^https:\S+/gm))).toEqual(new Set(['https://ollama.com/api/chat']))
    expect((await round(1, [], { TOKEN_FACTORY_KEY: FACTORY_KEY, OLLAMA_API_KEY: '' })).said).toContain(
      'No key for a model',
    )
  })
})
