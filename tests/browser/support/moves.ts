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
/** What moves so soon after a touch is its result. Our screens wait 500 after an answer themselves: flows/second-tap.ts. */
const TOUCH_MS = 700
/** And as many frames at least, or a busy machine would be too late with it. */
const TOUCH_FRAMES = 10
/** More may have come or gone than what is told of it. */
const MOST_TOLD = 12

/**
 * Runs in every page. In each frame it compares where everything stands that can be tapped. What is new doesn't count,
 * and neither does what went out of sight, only what stayed and moved. Whatever a touch brought about, also with an
 * answer that came later, belongs to it until they are on another page.
 */
const WATCHES = `(() => {
  if (window.top !== window || window.isTouched) return
  let touched = -Infinity, frames = Infinity, page = '', places = new Map(), changed = []
  let last = { what: 'nothing yet', at: 0 }
  const plain = (path) => path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id')
  const touch = () => { touched = performance.now(); frames = 0 }
  const byTouch = () => performance.now() - touched < ${String(TOUCH_MS)} || frames < ${String(TOUCH_FRAMES)}
  window.isTouched = touch
  for (const kind of ['pointerdown', 'pointerup', 'click', 'keydown', 'input', 'change', 'resize'])
    window.addEventListener(kind, touch, { capture: true, passive: true })
  let onTheirWay = 0
  window.isQuiet = () => onTheirWay === 0 && performance.now() - last.at > 400
  const watched = (real) => async (...asked) => {
    const [isTouched, from] = [byTouch(), page]
    onTheirWay += 1
    try {
      const answer = await real(...asked)
      const { pathname } = new URL(answer.url || location.href)
      last = { what: plain(pathname), at: performance.now() }
      if (isTouched && from === page) touch()
      return answer
    } finally { onTheirWay -= 1 }
  }
  // A test may put its own in between, to slow an answer or to lose it. That one is watched as well.
  let fetches = watched(window.fetch.bind(window))
  Object.defineProperty(window, 'fetch', { get: () => fetches, set: (theirs) => { fetches = watched(theirs) } })
  window.addEventListener('load', ({ target }) => {
    if (target instanceof HTMLImageElement) last = { what: 'a picture', at: performance.now() }
  }, true)
  document.fonts?.addEventListener('loadingdone', () => { last = { what: 'the letters', at: performance.now() } })
  const named = (one) => one.dataset?.step ?? (one.textContent ?? '').trim().slice(0, 40)
  const short = (sign, one) => sign + (one.nodeType === 1
    ? one.localName + (one.className ? '.' + String(one.className).split(' ')[0] : '') + (one.dataset?.step ? '[' + one.dataset.step + ']' : '') + ' ' : '') + JSON.stringify((one.textContent ?? '').trim().slice(0, 50))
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
    frames += 1
    if (location.pathname !== page) { page = location.pathname; touched = -Infinity; frames = Infinity; places = new Map(); }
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
    if (moved.length > 0 && !byTouch()) {
      const [{ one, down, right }] = moved
      window.itMoved?.(JSON.stringify({ page: plain(page), what: named(one), down: Math.round(down), right: Math.round(right),
        others: moved.length - 1, after: last.what, ms: Math.round(now - last.at), changed: changed.slice(0, ${String(MOST_TOLD)}) }))
    }
    changed = []
  }
  requestAnimationFrame(look)
})()`

/**
 * What still moves something, and why it may for now. Whoever repairs it takes it out here. One of `came` has to be
 * there, as `changed` says it, and nothing else but `along`. With `first`, more may have changed below, but that has to
 * be the uppermost that moved.
 */
const STILL_MOVES: { page: string; came: string[]; along: string[]; first?: string; why: string }[] = [
  {
    page: '/threads/:id',
    came: ['+a.big[shelf.choose]'],
    along: [],
    why: 'Whether they look after a child is known only later than the story. To be repaired after 30 December 2026.',
  },
  {
    page: '/threads/:id',
    came: ['+section.card[gathering.waits]'],
    along: [],
    first: 'gathering.add-side',
    why: 'Somebody asks them something else, and it comes in below the story. To be repaired after 30 December 2026.',
  },
  {
    page: '/threads/:id',
    came: ['-h2[listen.title]'],
    along: ['-a.plain[report.thread]', '~'],
    why: 'The other one takes the title away. To be repaired after 30 December 2026.',
  },
  {
    page: '/threads/:id',
    came: ['+ul.col "Read aloud by AI'],
    along: ['-p.unseen ', '-button.big[story.read-standard] ', '+div.col "In my own voice'],
    why: 'They tapped "Read it to me" before it was known what was read already. For half a second nothing there takes a tap.',
  },
  {
    page: '/me/taken-out',
    came: ['+section.card[taken.thing]'],
    along: [],
    why: 'Something else was taken out meanwhile, and comes first. For half a second no button there takes a tap.',
  },
  {
    page: '/circles/:id',
    came: ['~"Write a letter to '],
    along: ['~', '+a.big[invite.open]'],
    why: 'Whoever is on the card that is open gets a longer name, and a button takes two lines. To be repaired after 30 December 2026.',
  },
]

export const mayStillMove = ({ page, what, changed }: Moved): boolean =>
  STILL_MOVES.some(({ page: there, came, along, first }) => {
    const isOneOf = (starts: string[]) => (one: string) => starts.some((start) => one.startsWith(start))
    if (first !== undefined) return page === there && what === first && changed.some(isOneOf(came))
    return (
      page === there &&
      changed.length < MOST_TOLD &&
      changed.some(isOneOf(came)) &&
      changed.every(isOneOf([...came, ...along]))
    )
  })

const noticed = new WeakMap<Tab, Moved[]>()

/** From the next page on. A phone that is watched already stays so. */
export async function watchesMoves(tab: Tab): Promise<void> {
  if (noticed.has(tab)) return
  const moves: Moved[] = []
  noticed.set(tab, moves)
  tab.hears('Runtime.bindingCalled', ({ name, payload }) => {
    if (name === 'itMoved') moves.push(JSON.parse(String(payload)) as Moved)
  })
  await tab.ask('Page.enable')
  await tab.ask('Runtime.enable')
  await tab.ask('Runtime.addBinding', { name: 'itMoved' })
  await tab.ask('Page.addScriptToEvaluateOnNewDocument', { source: WATCHES })
}

/** What has moved since it was last asked, over all pages. */
export async function movesIn(tab: Tab): Promise<Moved[]> {
  const moves = noticed.get(tab)
  if (!moves) throw new Error('Nobody watches this phone')
  // Whatever was said before this answer is here by then.
  await tab.run('0')
  return moves.splice(0)
}
