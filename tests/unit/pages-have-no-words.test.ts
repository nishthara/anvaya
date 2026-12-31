import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { wordsIn } from '../support/words-in-pages'

/**
 * A page takes every word from the places for words, so that all of them can be read, changed and translated there.
 */
const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const PLACES = [/^web(?:-[a-z]+)*\/src\/copy\//u, /^web\/src\/flows\/same-words\//u]
/** Which of the sentences in those places AI may translate. It shows none itself. */
const NAMES_THEM_ONLY = 'web/src/flows/plain-words.ts'

/** Outside of them today, and how many texts. It only ever gets less: a new one goes to the places above. */
const OUTSIDE = { 'teaser/index.html': 136, 'web-lamp/index.html': 3 }

const folders = readdirSync(ROOT).filter((name) => /^(?:web(?:-[a-z]+)*|teaser)$/u.test(name))
const files = folders.flatMap((folder) =>
  readdirSync(`${ROOT}${folder}`, { recursive: true, encoding: 'utf8' })
    .map((name) => `${folder}/${name.replaceAll('\\', '/')}`)
    .filter((path) => /^[\w-]+\/(?:src\/.+\.(?:tsx?|css)|index\.html)$/u.test(path)),
)
const pages = files.filter((path) => path !== NAMES_THEM_ONLY && !PLACES.some((place) => place.test(path)))

describe('the pages', () => {
  it('are found in every design', () => {
    expect(folders).toEqual(expect.arrayContaining(['teaser', 'web', 'web-grey', 'web-lamp']))
    for (const folder of ['web', 'web-grey', 'web-lamp'])
      expect(pages.filter((path) => path.startsWith(`${folder}/`)).length).toBeGreaterThan(20)
  })

  it('have no words of their own', () => {
    const own = pages.flatMap((path) => {
      const words = wordsIn(path, readFileSync(`${ROOT}${path}`, 'utf8'))
      return words.length === 0 ? [] : [{ path, words }]
    })
    expect(
      own.filter(({ path }) => !(path in OUTSIDE)),
      'These belong in src/copy',
    ).toEqual([])
    expect(Object.fromEntries(own.map(({ path, words }) => [path, words.length]))).toEqual(OUTSIDE)
  })
})

describe('a text is found', () => {
  it.each([
    ['between tags', '<p>send</p>', ['send']],
    ['between tags, with something in it', '<p>Hello {name}, come in</p>', ['Hello', ', come in']],
    ['when it depends on something', "<p>{isNew ? 'new' : words.old}</p>", ['new']],
    ['when it is there only sometimes', "<p>{isNew && 'new'}</p>", ['new']],
    ['when it is put together', "<p>{name + ' is here'}</p>", ['is here']],
    ['with something filled in', '<p>{`for ${name}`}</p>', ['for {}']],
    ['in a label', '<button aria-label="close" />', ['close']],
    ['in a label that depends on something', "<img alt={isMine ? 'me' : name} />", ['me']],
    ['beside the page', "const TITLE = 'Take it out'", ['Take it out']],
    ['beside the page, with something filled in', 'const title = `Hello ${name}`', ['Hello {}']],
    ['beside the page, as one word', "const title = 'Send'", ['Send']],
    ['in a list', "const steps = { first: 'Choose somebody.' }", ['Choose somebody.']],
  ])('%s', (_where, code, words) => {
    expect(
      wordsIn('web/src/page.tsx', `export const page = () => { ${code.startsWith('<') ? `return ${code}` : code} }`),
    ).toEqual(words)
  })

  it('in a style, and in the page around the app', () => {
    expect(wordsIn('web/src/page.css', ".new::before { content: 'New '; }")).toEqual(['New'])
    const page = '<title>Come in</title><meta name="description" content="For all" /><img alt="A moon" /><p>Hello</p>'
    expect(wordsIn('web/index.html', page).toSorted()).toEqual(['A moon', 'Come in', 'For all', 'Hello'])
  })

  it('under a film', () => {
    const film = 'WEBVTT\n\n1\n00:01.000 --> 00:02.000\nHello\nto you.\n\n2\n00:03.000 --> 00:04.000\nCome in.\n'
    expect(wordsIn('web/index.html', `<script>const SAID = \`${film}\`</script>`)).toEqual([
      'Hello to you.',
      'Come in.',
    ])
  })

  it.each([
    ['our own name', '<h1>Anvaya</h1>'],
    ['signs and numbers', '<p>· 3 …&nbsp;</p>'],
    ['words from their place', '<p aria-label={words.send}>{words.send}</p>'],
    ['classes, kinds and addresses', '<a className={isNew ? "card strong" : "card"} href="/children" type="button" />'],
    ['what is compared', "<p>{state === 'Not yet' && words.no}</p>"],
    ['what only developers read', "<p>{never(new Error('This is never shown'))}</p>"],
  ])('and not in %s', (_what, code) => {
    expect(wordsIn('web/src/page.tsx', `export const page = () => ${code}`)).toEqual([])
  })
})
