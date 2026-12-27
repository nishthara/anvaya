import type { Tab } from './chrome'

/** Something to tap that went to another place although nobody had touched anything. */
export interface Moved {
  /** The page, without the ids in its address. */
  page: string
  /** What to tap, by its step or its first words. */
  what: string
  /** How far, in pixels of the page: down and to the right are more. */
  down: number
  right: number
  /** How many others went with it. */
  others: number
  /** The last answer before it, and how long before. */
  after: string
  ms: number
  /** What came or went in the page just before. */
  changed: string[]
}

/** A line of text may settle by a pixel when its box is rounded anew. Nobody misses a button for that. */
const NOBODY_NOTICES = 2
/** As long after a touch as Chrome too takes what moves for its result. */
const TOUCH_MS = 500

/**
 * Runs in every page. In each frame it compares where everything stands that can be tapped. What is new doesn't count,
 * and neither does what went out of sight, only what stayed and moved. Whatever a touch brought about, also with an
 * answer that came later, belongs to it until they are on another page.
 */
const WATCHES = `(() => {
  if (window.top !== window || window.itsMoves) return
  const moves = (window.itsMoves = [])
  let touched = -Infinity, page = '', places = new Map(), changed = []
  let last = { what: 'nothing yet', at: 0 }
  const plain = (path) => path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id')
  const touch = () => { touched = performance.now() }
  for (const kind of ['pointerdown', 'pointerup', 'click', 'keydown', 'input', 'change', 'resize'])
    window.addEventListener(kind, touch, { capture: true, passive: true })
  const real = window.fetch
  let onTheirWay = 0
  window.isQuiet = () => onTheirWay === 0 && performance.now() - last.at > 400
  window.fetch = async (...asked) => {
    const isTouched = performance.now() - touched < ${String(TOUCH_MS)}
    const from = page
    onTheirWay += 1
    try {
      const answer = await real(...asked)
      const { pathname } = new URL(answer.url || location.href)
      last = { what: plain(pathname), at: performance.now() }
      if (isTouched && from === page) touch()
      return answer
    } finally { onTheirWay -= 1 }
  }
  window.addEventListener('load', ({ target }) => {
    if (target instanceof HTMLImageElement) last = { what: 'a picture', at: performance.now() }
  }, true)
  document.fonts?.addEventListener('loadingdone', () => { last = { what: 'the letters', at: performance.now() } })
  const named = (one) => one.dataset?.step ?? (one.textContent ?? '').trim().slice(0, 40)
  const short = (sign, one) => sign + (one.nodeType === 1
    ? one.localName + (one.className ? '.' + String(one.className).split(' ')[0] : '') + ' ' : '') + JSON.stringify((one.textContent ?? '').trim().slice(0, 50))
  new MutationObserver((all) => {
    for (const { type, addedNodes, removedNodes, target } of all) {
      if (type === 'characterData') changed.push(short('~', target))
      for (const one of addedNodes) changed.push(short('+', one))
      for (const one of removedNodes) changed.push(short('-', one))
    }
  }).observe(document, { childList: true, characterData: true, subtree: true })
  const look = () => {
    requestAnimationFrame(look)
    const now = performance.now()
    if (location.pathname !== page) { page = location.pathname; touched = -Infinity; places = new Map(); }
    const next = new Map(), moved = []
    for (const one of document.querySelectorAll('button, a[href], input, select, textarea, summary')) {
      if (!one.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
      const { left, top, width, height } = one.getBoundingClientRect()
      if (width < 2 || height < 2) continue
      const place = { x: left, y: top, inX: left + scrollX, inY: top + scrollY, isInSight: top < innerHeight && top + height > 0 }
      next.set(one, place)
      const old = places.get(one)
      if (!old) continue
      const far = (a, b) => Math.abs(a - b) > ${String(NOBODY_NOTICES)}
      const isElsewhere = (far(old.inX, place.inX) && far(old.x, place.x)) || (far(old.inY, place.inY) && far(old.y, place.y))
      if (isElsewhere && (old.isInSight || place.isInSight)) moved.push({ one, down: place.inY - old.inY, right: place.inX - old.inX })
    }
    places = next
    if (moved.length > 0 && now - touched > ${String(TOUCH_MS)}) {
      const [{ one, down, right }] = moved
      moves.push({ page: plain(page), what: named(one), down: Math.round(down), right: Math.round(right),
        others: moved.length - 1, after: last.what, ms: Math.round(now - last.at), changed: changed.slice(0, 6) })
    }
    changed = []
  }
  requestAnimationFrame(look)
})()`

/** From the next page on. Gives back how to end it. */
export async function watchesMoves(tab: Tab): Promise<() => Promise<unknown>> {
  await tab.ask('Page.enable')
  const { identifier } = await tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: WATCHES })
  return () => tab.ask('Page.removeScriptToEvaluateOnNewDocument', { identifier })
}
export const movesIn = async (tab: Tab): Promise<Moved[]> => (await tab.run('window.itsMoves ?? []')) as Moved[]
