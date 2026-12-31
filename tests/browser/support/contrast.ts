import type { Tab } from './chrome'

/** How many times lighter one has to be than the other, for words, and for large words and signs. As WCAG 2.2 AA says. */
const WORDS = 4.5
const LARGE = 3
/** A colour behind a word counts from this share of its place on. Less is an edge, or the word beside it. */
const SHARE = 0.1
/** A page that is still coming in is measured anew. */
const MOST_TRIES = 5

interface Read {
  /** How many words and signs were measured. */
  count: number
  /** All of the words, so that a test can say what must have been among them. */
  words: string
  /** Each that can't be read, with its colours. */
  bad: string[]
}

/** Nothing floats over the page, and nothing moves. Then every word and sign that is there: its colour, and its place. */
const FIND = `(within) => {
  const paper = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })
  const inNumbers = (colour) => {
    paper.clearRect(0, 0, 1, 1)
    paper.fillStyle = colour
    paper.fillRect(0, 0, 1, 1)
    const [red, green, blue, alpha] = paper.getImageData(0, 0, 1, 1).data
    return [red, green, blue, alpha / 255]
  }
  const showsThrough = (one) => {
    let all = 1
    for (let at = one; at; at = at.parentElement) all *= Number(getComputedStyle(at).opacity)
    return all
  }
  window.scrollTo(0, 0)
  for (const one of document.body.querySelectorAll('*')) {
    const { position } = getComputedStyle(one)
    if (position === 'fixed') one.style.setProperty('position', 'static', 'important')
    if (position === 'sticky') one.style.setProperty('position', 'relative', 'important')
  }
  const found = []
  window.placeOf = (one) => {
    const { left, top, width, height } = one.getBoundingClientRect()
    return [left, top + scrollY, width, height].map(Math.round).join()
  }
  const add = (one, words, colour, boxes, limit) => {
    const places = [...boxes].map(({ left, top, width, height }) => [left, top + scrollY, width, height])
      .filter(([, , width, height]) => width > 2 && height > 2)
    if (places.length === 0 || one.closest('.unseen') || !one.closest(within)) return
    const [red, green, blue, alpha] = inNumbers(colour)
    const seen = alpha * showsThrough(one)
    // What can't be seen at all isn't there for anybody, as in a scene that is still to come.
    if (seen > 0) found.push({ words, colour: [red, green, blue], seen, places, limit, one, at: placeOf(one) })
  }
  const limitOf = ({ fontSize, fontWeight }) => {
    const size = parseFloat(fontSize)
    return size >= 24 || (size >= 18.66 && Number(fontWeight) >= 700) ? ${String(LARGE)} : ${String(WORDS)}
  }
  const isSeen = (one) => one.checkVisibility({ visibilityProperty: true })
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const [text, one] = [walk.currentNode, walk.currentNode.parentElement]
    // A drawn emoji has its own colours.
    if (!/[^\\s\\p{Extended_Pictographic}\\uFE0F]/u.test(text.data) || !isSeen(one) || one.closest('script, style, option')) continue
    const range = document.createRange()
    range.selectNodeContents(text)
    const style = getComputedStyle(one)
    add(one, text.data.trim(), one.closest('svg') ? style.fill : style.color, range.getClientRects(), limitOf(style))
  }
  for (const one of document.querySelectorAll('input:not([type=checkbox], [type=radio], [type=file]), textarea, select')) {
    if (!isSeen(one)) continue
    const isHint = !one.value && one.placeholder
    const style = getComputedStyle(one, isHint ? '::placeholder' : null)
    const { left, top, width, height } = one.getBoundingClientRect()
    const inside = { left: left + 6, top: top + 6, width: width - 12, height: height - 12 }
    add(one, one.value || one.placeholder || '(an empty field)', style.color, [inside], limitOf(getComputedStyle(one)))
  }
  for (const one of document.querySelectorAll('svg.cut-out')) {
    const shape = one.querySelector('path, circle, rect')
    if (!shape || !isSeen(one)) continue
    const near = one.closest('a, button, summary, label, p')?.innerText.trim()
    add(one, 'the sign of "' + (near ?? '') + '"', getComputedStyle(shape).fill, [one.getBoundingClientRect()], ${String(LARGE)})
  }
  window.foundToRead = found
  const only = new CSSStyleSheet()
  only.replaceSync(\`
    *, *::before, *::after, *::placeholder {
      -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important;
      text-shadow: none !important; caret-color: transparent !important; transition: none !important }
    svg text { fill: transparent !important }
    svg.cut-out > * { visibility: hidden !important }\`)
  window.withoutWords = only
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, only]
  const { scrollWidth, scrollHeight } = document.documentElement
  return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done([scrollWidth, scrollHeight]))))
}`

/**
 * Looks up what is painted behind each word, in a picture of the page without its words. Null when something has moved
 * since the places were noted, as when more of the page came in between.
 */
const COMPARE = `async (picture) => {
  const hasMoved = window.foundToRead.some(({ one, at }) => window.placeOf(one) !== at)
  const bytes = Uint8Array.from(atob(picture), (one) => one.charCodeAt(0))
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
  const scale = image.width / document.documentElement.scrollWidth
  const paper = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })
  paper.drawImage(image, 0, 0)
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== window.withoutWords)
  if (hasMoved) return null

  const light = (colour) => {
    const [red, green, blue] = colour.map((one) => (one / 255 <= 0.04045 ? one / 3294.6 : ((one / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
  }
  const between = (one, other) => {
    const [low, high] = [light(one), light(other)].sort((a, b) => a - b)
    return (high + 0.05) / (low + 0.05)
  }
  const behind = ([left, top, width, height]) => {
    const [x, y] = [Math.max(0, Math.round(left * scale)), Math.max(0, Math.round(top * scale))]
    const right = Math.min(image.width, Math.round((left + width) * scale))
    const bottom = Math.min(image.height, Math.round((top + height) * scale))
    if (right <= x || bottom <= y) return []
    const { data } = paper.getImageData(x, y, right - x, bottom - y)
    const counts = new Map()
    for (let at = 0; at < data.length; at += 4) {
      const colour = data[at] + ',' + data[at + 1] + ',' + data[at + 2]
      counts.set(colour, (counts.get(colour) ?? 0) + 1)
    }
    const enough = (data.length / 4) * ${String(SHARE)}
    const often = [...counts].sort(([, a], [, b]) => b - a)
    // Where no colour is there often, as over a photo, the most frequent one stands for all.
    return often.filter(([, count], n) => n === 0 || count >= enough).map(([colour]) => colour.split(',').map(Number))
  }
  const bad = new Set()
  for (const { words, colour, seen, places, limit } of window.foundToRead)
    for (const ground of places.flatMap(behind)) {
      const mixed = colour.map((one, n) => one * seen + ground[n] * (1 - seen))
      const times = between(mixed, ground)
      if (times < limit)
        bad.add(words.slice(0, 60) + ': ' + mixed.map(Math.round) + ' on ' + ground + ' is ' + times.toFixed(1) + ', not ' + limit)
    }
  return { count: window.foundToRead.length, words: window.foundToRead.map(({ words }) => words).join('\\n'), bad: [...bad] }
}`

/**
 * Measures the whole page as it is painted, so a ground may come from anywhere: a border, a gradient, or a page below. It
 * changes the page a little, so nobody taps in it afterwards. `within` is for what lies over the page: nothing else is
 * measured then.
 *
 * What it can't tell:
 * - words over a photo, a film or a drawing with many colours. It takes the colour that is there most often.
 * - drawings: faces, puppets, the moon. Of the signs it knows only the icons.
 * - edges: of fields, buttons and whatever is chosen, and the ring around what has the focus.
 * - what the phone draws by itself: an open list of choices, a date, the player of a film.
 * - what is there only for a moment, or only while a finger is on it.
 * - whether something else lies over the words.
 */
export async function readsEverything({ ask, run }: Pick<Tab, 'ask' | 'run'>, within = 'body'): Promise<Read> {
  for (let tries = 0; tries < MOST_TRIES; tries += 1) {
    const [width, height] = (await run(`(${FIND})(${JSON.stringify(within)})`)) as [number, number]
    const clip = { x: 0, y: 0, width, height, scale: 1 }
    const { data } = await ask('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip })
    const read = (await run(`(${COMPARE})(${JSON.stringify(data)})`)) as Read | null
    if (read) return read
  }
  throw new Error('The page never came to rest, so nothing could be measured')
}
