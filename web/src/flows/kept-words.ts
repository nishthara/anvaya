import type { CircleId, KeptWord, TurnId, WordId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { hold, madeOf } from './held'
import { createPage, troubleWith } from './page'
import type { KeptPage, PageState, PageTrouble } from './page'
import { restsWhenMoved } from './second-tap'
import { createPlayer, voiceOf } from './player'
import type { PlayerState, Sound } from './player'
import { together } from './together'

type Doing = { is: 'nothing' | 'working' } | { is: 'refused'; why: PageTrouble }

/** One word of a story. `at` is its place among all of them, from 0. */
export interface SaidWord {
  at: number
  text: string
  startMs: number
  endMs: number
}

export interface StoryWords {
  /** Its name, for saying who sees a word that is kept. */
  circle: string
  /** `kept` is null until somebody in the circle keeps it. With `mine`, the person looking does. */
  tapped: (SaidWord & { kept: KeptWord | null }) | null
  sound: PlayerState
  doing: Doing
}

export interface StoryWordsFlow extends KeptPage<StoryWords> {
  /** Plays just that word in the teller's own voice, and opens it. The first tap asks which ones are kept, and not before. */
  tap: (word: SaidWord) => Promise<void>
  /** Say before that everybody in the circle sees it. Never say who keeps one. */
  keep: () => Promise<void>
  letGo: () => Promise<void>
  /** Closes the word. */
  leave: () => void
}

export interface OurWords {
  /** Its name. */
  circle: string
  /** Oldest first, each once. A tap plays it, and only one's own can be let go. */
  words: KeptWord[]
  /** `what` is the id of a word. */
  sound: PlayerState
  doing: Doing
  /** A line may just have moved under a finger. Only turn the buttons off: what else changes would move too. */
  isResting: boolean
}

export interface OurWordsFlow extends KeptPage<OurWords> {
  play: (word: KeptWord) => Promise<void>
  /** Stops the word, also while it is being made ready. */
  quiet: () => void
  letGo: (id: WordId) => Promise<void>
}

interface Needs {
  call: Call
  sound: () => Sound
  circleId: CircleId
}

const NOTHING: Doing = { is: 'nothing' }

/** What both have: the words of a circle, one player, and one thing at a time. */
function createKept({ call, sound, circleId }: Needs) {
  const page = createPage(async () => {
    const all = await together(call('ourWords', { circleId }), call('seeCircle', { circleId }))
    if (!all.ok) return all
    const [{ items: words }, { name: circle }] = all.data
    return { ok: true, data: { words, circle } }
  })
  const player = createPlayer(sound)
  const doing = hold<Doing>(NOTHING)
  return {
    page,
    player,
    doing,
    words: () => {
      const seen = page.now()
      return seen.show === 'ready' ? seen.data.words : []
    },
    does: async (ask: () => Promise<Result<unknown>>): Promise<void> => {
      if (doing.now().is === 'working') return
      doing.set({ is: 'working' })
      const done = await ask()
      if (done.ok || done.error === 'not_found') await page.open()
      doing.set(done.ok ? NOTHING : { is: 'refused', why: troubleWith(done.error) })
    },
    close: () => {
      page.close()
      player.stop()
    },
  }
}

const isSame = (kept: KeptWord, turnId: TurnId, word: SaidWord) =>
  kept.turnId === turnId && kept.startMs === word.startMs && kept.text === word.text

/** Tapping the written words of one story. */
export function createStoryWords(needs: Needs & { turnId: TurnId }): StoryWordsFlow {
  const { call, turnId } = needs
  const { page, player, doing, words, does, close } = createKept(needs)
  const tapped = hold<SaidWord | null>(null)
  const keptAs = (word: SaidWord) => words().find((one) => isSame(one, turnId, word)) ?? null
  /** A refusal that comes after another word was tapped isn't about that one. */
  const doesWith = async (word: SaidWord, ask: () => Promise<Result<unknown>>) => {
    await does(ask)
    if (tapped.now()?.at !== word.at && doing.now().is === 'refused') doing.set(NOTHING)
  }
  const state = madeOf([page, player, doing, tapped], (): PageState<StoryWords> => {
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    const word = tapped.now()
    const open = word && { ...word, kept: keptAs(word) }
    return { show: 'ready', data: { circle: seen.data.circle, tapped: open, sound: player.now(), doing: doing.now() } }
  })
  return {
    ...{ now: state.now, watch: state.watch, close, kept: page.kept },
    /** A page may have many stories, and most are read without a tap. */
    open: () => (tapped.now() ? page.open() : Promise.resolve()),
    async tap(word) {
      if (tapped.now()?.at !== word.at && doing.now().is === 'refused') doing.set(NOTHING)
      tapped.set(word)
      const played = player.play(String(word.at), voiceOf(call, turnId), word)
      if (page.now().show !== 'ready') await page.open()
      await played
    },
    async keep() {
      const word = tapped.now()
      if (word) await doesWith(word, () => call('keepWord', { turnId, word: word.at }))
    },
    async letGo() {
      const word = tapped.now()
      const kept = word && keptAs(word)
      if (word && kept?.mine) await doesWith(word, () => call('letWordGo', { wordId: kept.id }))
    },
    leave() {
      player.stop()
      tapped.set(null)
      if (doing.now().is === 'refused') doing.set(NOTHING)
    },
  }
}

/** "Our words": every word that somebody in the circle keeps. */
export function createOurWords(needs: Needs): OurWordsFlow {
  const { call } = needs
  const { page, player, doing, words, does, close } = createKept(needs)
  const rests = restsWhenMoved(page, (seen) => seen.words.map(({ id }) => id))
  const state = madeOf([rests, page, player, doing], (): PageState<OurWords> => {
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    return { show: 'ready', data: { ...seen.data, sound: player.now(), doing: doing.now(), isResting: rests.now() } }
  })
  return {
    ...{ now: state.now, watch: state.watch, open: page.open, close, kept: page.kept },
    async play(word) {
      await player.play(word.id, voiceOf(call, word.turnId), word)
    },
    quiet: player.stop,
    async letGo(id) {
      if (!rests.now() && words().some((one) => one.id === id && one.mine))
        await does(() => call('letWordGo', { wordId: id }))
    },
  }
}
