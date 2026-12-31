import ts from 'typescript'

/** What a page shows or reads out, though it doesn't stand between its tags. */
const SHOWN = new Set(['title', 'alt', 'placeholder', 'label', 'summary', 'aria-label', 'aria-description'])
SHOWN.add('aria-roledescription').add('aria-valuetext').add('aria-placeholder')
const LETTER = /\p{L}/u
/** Outside of a page, one word alone may be the name of a script or a phone. A drawing has no whole word in it. */
const isSentence = (text: string) =>
  /^[^\p{L}]*\p{Lu}|[.?!…]$/u.test(text) &&
  /\S\s+\S/u.test(text) &&
  /(?<![^\s({])\p{L}[\p{Ll}’']+(?![^\s,.?!…:;)}])/u.test(text)
/** Our own name is the same in every language. */
const isOurName = (text: string) => /^[\s·]*(?:\{\}[\s·]*)?Anvaya$/u.test(text)

/** Every text that a file shows to people and has written into itself. */
export function wordsIn(path: string, source: string): string[] {
  const found = path.endsWith('.html') ? inHtml(source) : path.endsWith('.css') ? inCss(source) : inCode(path, source)
  return found
    .flatMap(linesUnderAFilm)
    .map((text) => text.replaceAll(/\s+/gu, ' ').trim())
    .filter((text) => !isOurName(text))
}

/** What is said in a film stands in one text, with a number and a time above each line. */
const linesUnderAFilm = (text: string) =>
  text.startsWith('WEBVTT') ? text.split(/\n{2,}/u).flatMap((one) => one.split(/-->.*\n/u).slice(1)) : [text]

const textOf = (node: ts.Node): string | null => {
  if (ts.isJsxText(node)) return node.text.replaceAll(/&\w+;/gu, '')
  if (ts.isStringLiteralLike(node)) return node.text
  if (!ts.isTemplateExpression(node)) return null
  return [node.head, ...node.templateSpans.map(({ literal }) => literal)].map(({ text }) => text).join('{}')
}

function inCode(path: string, source: string): string[] {
  const found: string[] = []
  const isText = (text: string) => isSentence(text) || (path.endsWith('.tsx') && /^\p{Lu}\p{Ll}+$/u.test(text))
  const look = (node: ts.Node, isShown: boolean) => {
    if (isForNobody(node)) return
    const text = textOf(node)
    if (text !== null && (isShown ? LETTER.test(text) : isText(text))) found.push(text)
    ts.forEachChild(node, (one) => {
      if (!isCompared(node, one)) look(one, isShownIn(node, one, isShown))
    })
  }
  look(ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true), false)
  return found
}

/** What is imported, compared, or said to developers. */
const isForNobody = (node: ts.Node) =>
  ts.isImportDeclaration(node) ||
  ts.isExportDeclaration(node) ||
  ts.isLiteralTypeNode(node) ||
  ts.isThrowStatement(node) ||
  (ts.isNewExpression(node) && node.expression.getText().endsWith('Error'))

const { AmpersandAmpersandToken, BarBarToken, PlusToken, QuestionQuestionToken } = ts.SyntaxKind
const signOf = (node: ts.Node) => (ts.isBinaryExpression(node) ? node.operatorToken.kind : null)
const isCompared = (node: ts.Node, child: ts.Node) =>
  ts.isStringLiteralLike(child) && /^[!=]==$/u.test(ts.isBinaryExpression(node) ? node.operatorToken.getText() : '')

/** Whether whatever stands there is seen as it is, also when it depends on something. */
function isShownIn(node: ts.Node, child: ts.Node, isShown: boolean): boolean {
  if (ts.isJsxElement(node) || ts.isJsxFragment(node)) return !ts.isJsxOpeningElement(child)
  if (ts.isJsxAttribute(node)) return SHOWN.has(node.name.getText())
  return isShown && handsOn(node, child)
}
function handsOn(node: ts.Node, child: ts.Node): boolean {
  if (ts.isConditionalExpression(node)) return child !== node.condition
  const sign = signOf(node)
  if (sign === AmpersandAmpersandToken) return child === (node as ts.BinaryExpression).right
  if (sign !== null) return [BarBarToken, PlusToken, QuestionQuestionToken].includes(sign)
  return ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)
}

const inCss = (source: string) =>
  [...source.matchAll(/(?<![\w-])content:\s*(["'])(.*?)\1/gu)].flatMap(([, , text = '']) =>
    LETTER.test(text) ? [text] : [],
  )

const TELLS = /^(?:description|(?:og|twitter):(?:title|description|site_name|image:alt))$/u
function inHtml(source: string): string[] {
  const page = source.replaceAll(/<!--.*?-->|<(script|style)\b.*?<\/\1>/gsu, '')
  const tags = [...page.matchAll(/<[a-z][^>]*>/giu)].flatMap(([tag]) => {
    const has = new Map(
      [...tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/gu)].map(([, name = '', value = '']) => [name, value]),
    )
    const told = TELLS.test(has.get('name') ?? has.get('property') ?? '') ? [has.get('content') ?? ''] : []
    return [...told, ...[...has].flatMap(([name, value]) => (SHOWN.has(name) ? [value] : []))]
  })
  const inScripts = [...source.matchAll(/<script\b[^>]*>(.*?)<\/script>/gsu)].flatMap(([, code = '']) =>
    inCode('.js', code),
  )
  const between = page.split(/<[^>]*>/u).map((text) => text.replaceAll(/&#?\w+;/gu, ''))
  return [...tags, ...between, ...inScripts].filter((text) => LETTER.test(text))
}
