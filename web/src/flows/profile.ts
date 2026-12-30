import type { City, Language, PersonId, Profile } from '@anvaya/shared'
import { NewName } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import { atMost } from './at-most'
import { hold, madeOf } from './held'
import type { Flow } from './held'
import { createPage, troubleWith } from './page'
import type { PageTrouble } from './page'
import { together } from './together'

/** `city`: a city needs its country, and a country its city. Both can be left empty. */
export type ProfileTrouble = 'name' | 'city' | PageTrouble

export type ProfileState =
  | { show: 'loading' }
  | { show: PageTrouble | 'gone' }
  | {
      show: 'profile'
      /** With `me.check`, others go on seeing the name, city and picture from before. */
      me: Profile
      /** "May AI write down and translate what you say?" Null while they never answered. */
      aiAllowed: boolean | null
      /** When they said so. Null while they never did. */
      aiAnsweredAt: string | null
      /** An answer of theirs waits on this phone, and goes when they sign out here. Say so above that button. */
      hasUnsent: boolean
      doing: 'nothing' | 'working' | 'saved'
      trouble: ProfileTrouble | null
      /** While they sign out. Nothing about AI can be chosen there until it is done. */
      isLeaving: boolean
    }
  /** Signed out on this phone. Go to where people sign in. */
  | { show: 'left' }

/** As it is in the fields. */
export interface Written {
  name: string
  language: Language
  cityName: string
  /** Two letters, from `countriesIn(language)`. Empty when they chose none. */
  country: string
}

export interface ProfileFlow extends Flow<ProfileState> {
  open: () => Promise<void>
  close: () => void
  save: (written: Written) => Promise<void>
  /** Kept at once, or right after what is on its way. The last word counts. A no deletes what AI made of what they said, so say that before. A yes makes it again. */
  allowAi: (allowed: boolean) => Promise<void>
  signOut: () => Promise<void>
}

const LOOK_EVERY_MS = 5000

interface Said {
  doing: 'nothing' | 'working' | 'saved'
  trouble: ProfileTrouble | null
  isLeaving: boolean
  hasLeft: boolean
}

const NOTHING: Said = { doing: 'nothing', trouble: null, isLeaving: false, hasLeft: false }

export function createProfile(
  call: Call,
  waitsHere: (whose: PersonId) => Promise<boolean> = () => Promise.resolve(false),
): ProfileFlow {
  const said = hold<Said>(NOTHING)
  /** Once they pressed "sign out", also when no answer came. */
  let isForgotten = false
  const page = createPage(
    async () => {
      const all = await together(call('seeProfile', {}), call('seeConsents', {}))
      if (!all.ok) return all
      const [me, consents] = all.data
      const answered = consents.items.find(({ kind }) => kind === 'ai_processing')
      const about = { aiAllowed: answered?.granted ?? null, aiAnsweredAt: answered?.changedAt ?? null }
      return { ok: true, data: { me, ...about, hasUnsent: await atMost(waitsHere(me.id), false) } }
    },
    ({ me }) => (me.check && ['checking', 'waiting'].includes(me.check.status) ? LOOK_EVERY_MS : undefined),
  )

  function now(): ProfileState {
    const { hasLeft, ...rest } = said.now()
    if (hasLeft) return { show: 'left' }
    const seen = page.now()
    if (seen.show !== 'ready') return seen
    return { show: 'profile', ...seen.data, ...rest, hasUnsent: seen.data.hasUnsent && !isForgotten }
  }
  const state = madeOf([page, said], now)

  const stopWith = (trouble: ProfileTrouble) => {
    said.set({ ...NOTHING, trouble })
  }

  /** What they said about AI while something else was on its way. */
  let waiting: boolean | null = null

  async function does(what: () => Promise<Result<unknown>>, done: Partial<Said>, before?: Said): Promise<void> {
    if (said.now().doing === 'working') return
    await tries(what, done, before ?? NOTHING)
    const [granted, seen] = [waiting, page.now()]
    waiting = null
    if (granted === null || said.now().hasLeft) return
    // A no always goes: after a lost answer their yes may have been kept, though it isn't shown.
    if (!granted || seen.show !== 'ready' || !seen.data.aiAllowed) await answers(granted, before ?? said.now())
  }

  /** What is shown afterwards is what the backend has. What came of something else `before` still stands there. */
  async function tries(what: () => Promise<Result<unknown>>, done: Partial<Said>, before: Said): Promise<void> {
    said.set({ ...before, doing: 'working', isLeaving: done.hasLeft === true })
    const result = await what()
    if (!result.ok) {
      stopWith(troubleWith(result.error))
      return
    }
    if (!done.hasLeft) await page.open()
    said.set({ ...before, ...done })
  }

  /** The next answer makes up for whatever went wrong with this one, so only what came `before` both stays. */
  const answers = (granted: boolean, before = NOTHING) =>
    does(() => call('setConsent', { kind: 'ai_processing', granted }), {}, before)

  return {
    now: state.now,
    watch: state.watch,
    open: page.open,
    close: page.close,
    async save({ name, language, cityName, country }) {
      const seen = page.now()
      if (seen.show !== 'ready') return
      const newName = NewName.safeParse(name)
      const isWhole = (cityName.trim() === '') === (country === '')
      if (!newName.success || !isWhole) {
        stopWith(newName.success ? 'city' : 'name')
        return
      }
      const { me } = seen.data
      const city = country === '' ? null : { name: cityName.trim(), country }
      // Without a time zone of their own, it is the one of their city.
      const timeZone = isSame(me.city, city) ? me.timeZone : null
      const save = async (): Promise<Result<unknown>> => {
        // Maybe chosen or taken away since, on another phone.
        const kept = await call('seeProfile', {})
        if (!kept.ok) return kept
        const { pictureId } = kept.data
        return call('updateProfile', { name: newName.data, language, city, timeZone, pictureId })
      }
      await does(save, { doing: 'saved' })
    },
    async allowAi(granted) {
      if (said.now().doing === 'working') waiting = granted
      else await answers(granted)
    },
    signOut: () =>
      does(
        () => {
          isForgotten = true
          return call('signOut', {})
        },
        { hasLeft: true },
      ),
  }
}

const isSame = (one: City | null, other: City | null) => one?.name === other?.name && one?.country === other?.country
