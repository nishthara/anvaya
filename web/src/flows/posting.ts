import type { Result } from '../api/client'
import { createAfterSharing } from './after-sharing'
import { createFilesUp } from './files-up'
import { childrenFor, sayYesTo, whereNotAllowed } from './for-child'
import { hold } from './held'
import { troubleWith } from './page'
import { createPlayer } from './player'
import type { PostingFlow, PostingNeeds } from './posting-flow'
import { chosenAfter, filesOf, isPost, isReadyToPost, oneIfNeeded, withFiles } from './posting-state'
import { askingIn, circleOf, placeOf, readerOf, toRead } from './posting-state'
import { postTrouble } from './post-trouble'
import type { PostingState, Readable, Writing } from './posting-state'
import { createReading } from './reading'
import { createRecorder } from './recorder'
import { createSharing, newSendId, sendAsOf } from './sharing'
import type { SendAs, Shared, Written } from './sharing'
import { together } from './together'
import { createWhom, TO_EVERYBODY } from './whom'

export function createPosting({ call, put, listen, sound, start = {} }: PostingNeeds): PostingFlow {
  const state = hold<PostingState>({ show: 'loading' })
  const filesUp = createFilesUp(call, put)
  const sharing = createSharing(call)
  const after = createAfterSharing(call)
  const player = createPlayer(sound)
  const whom = createWhom(call)
  let secondsAllowed = 0
  const recorder = createRecorder(() => secondsAllowed, listen)
  let mayUseAi = false
  let wanted: Readable = 'voice'
  let gone: Shared[] = []
  /** The same until something went, so what did arrive without an answer never goes twice. */
  let sendId = newSendId()
  let watching: (() => void)[] = []

  const change = (make: (before: Writing) => Partial<Writing>) => {
    const before = state.now()
    if (before.show === 'writing') state.set(whom.seen({ ...before, ...make(before) }))
  }
  /** Those who haven't joined can't be chosen, so it says what works instead. */
  const lookInstead = () => {
    const now = state.now()
    if (now.show === 'writing')
      void whom.lookInstead(now, () => {
        change(() => ({}))
      })
  }
  const reading = createReading({
    call,
    files: filesUp,
    into: () => {
      const now = state.now()
      return now.show === 'writing' ? placeOf(now, now.chosen[0]) : ''
    },
    read: (text) => {
      change(({ words }) => ({ words: words.trim() === '' ? text : `${words}\n\n${text}` }))
    },
  })

  let loading: Promise<void> | null = null

  async function open(): Promise<void> {
    if (watching.length === 0) {
      watching = [
        recorder.watch(() => {
          change(() => ({ recorder: recorder.now() }))
        }),
        player.watch(() => {
          change(() => ({ sound: player.now() }))
        }),
        after.watch(() => {
          const now = state.now()
          if (now.show === 'shared') state.set({ ...now, things: after.now() })
        }),
        reading.watch(() => {
          change((before) => oneIfNeeded({ ...before, reading: reading.now() }))
        }),
      ]
    }
    const before = state.now()
    if (before.show === 'shared') after.begin(before.things)
    else if (before.show !== 'writing') await (loading ??= load().finally(() => (loading = null)))
  }

  async function load(): Promise<void> {
    state.set({ show: 'loading' })
    const all = await together(
      ...[call('seeProfile', {}), call('seeCircles', {}), call('seeLimits', {}), call('seeConsents', {})],
      childrenFor(call, start.childId),
    )
    if (!all.ok) {
      state.set({ show: troubleWith(all.error) })
      return
    }
    const [me, { items: circles }, limits, consents, forOne] = all.data
    secondsAllowed = limits.messageSeconds
    mayUseAi = consents.items.some(({ kind, granted }) => kind === 'ai_processing' && granted)
    if (circles.length === 0) {
      state.set({ show: 'no_circle' })
      return
    }
    const [only] = circles.length === 1 ? circles : circles.filter(({ id }) => id === start.circleId)
    const first = whom.seen({
      ...{ show: 'writing', me, circles, chosen: only ? [only.id] : [], words: '', files: [], happened: null },
      ...{ recorder: recorder.now(), secondsAllowed, when: { is: 'now' }, reading: { is: 'none' } },
      ...{ ...forOne, ...TO_EVERYBODY, ...(start.personId !== undefined && { to: 'one' }) },
      ...{ sending: false, trouble: null, cityNeeded: [], sentTo: [], sound: player.now() },
    })
    state.set(whom.choose(first, start.personId))
    lookInstead()
  }

  async function send(): Promise<void> {
    const now = state.now()
    if (now.show !== 'writing' || now.sending || !isReadyToPost(now)) return
    const sendAs = sendAsOf(now.when)
    if (!sendAs) {
      change(() => ({ trouble: 'wrong_day' }))
      return
    }
    player.stop()
    change(() => ({ sending: true, trouble: null, cityNeeded: [], notAllowed: [] }))
    const refused = await (isPost(now) ? post(now) : letters(now, sendAs))
    if (refused) await stay(refused, now)
    else showShared(now)
  }

  type No = Extract<Result<unknown>, { ok: false }>
  async function stay({ error, people = [] }: No, now: Writing): Promise<void> {
    const { forChild, chosen, me } = now
    const isAboutThem = error === 'said_not_them' || error === 'you_blocked_them'
    if (isAboutThem) change(({ circles }) => ({ circles: whom.refused({ ...now, circles }, error) }))
    const isChild = error === 'child_not_allowed_here' && forChild !== null
    const notAllowed = isChild ? await whereNotAllowed(call, { childId: forChild, me: me.id }, chosen) : []
    // A file may have been cleared meanwhile. AI's reading needs the ones it was made from.
    if (error === 'invalid_request' && !reading.draft()) filesUp.forget()
    change(({ circles }) => {
      const missing = new Map(circles.flatMap(({ members }) => members).map((member) => [member.id, member]))
      return {
        ...{
          sending: false,
          trouble: isAboutThem ? null : postTrouble(error),
          sentTo: gone.flatMap(({ circleIds }) => circleIds),
        },
        notAllowed,
        cityNeeded: people.flatMap((id) => missing.get(id) ?? []),
      }
    })
  }

  async function post(now: Writing) {
    return share(now, placeOf(now), (written) => sharing.post(written, now.chosen))
  }

  async function letters(now: Writing, sendAs: SendAs) {
    const to = readerOf(now)
    const done = new Set(gone.flatMap(({ circleIds }) => circleIds))
    for (const circleId of now.chosen.filter((id) => !done.has(id))) {
      const refused = await share(now, placeOf(now, circleId), (it) => sharing.letter(it, { circleId, to, sendAs }))
      if (refused) return refused
    }
    return null
  }

  /** Null when it went. */
  async function share(now: Writing, into: string, go: (written: Written) => Promise<Result<Shared>>) {
    const draft = reading.draft()
    // Its pages come with the reading.
    const sent = await filesUp.send(filesOf(now, draft?.from === 'pages'), into)
    if (!sent.ok) return sent
    const { words, happened, forChild } = now
    const written = { text: words.trim() || null, mediaIds: sent.data, happened, forChild }
    const shared = await go({ ...written, draftId: draft?.id ?? null, sendId })
    if (!shared.ok) return shared
    gone = [...gone, shared.data]
    sendId = newSendId()
    return null
  }

  function showShared(sent: Writing): void {
    const now = state.now()
    if (now.show !== 'writing') return
    reading.close()
    // They may have tapped somebody else, or said who it is, while it went.
    const reader = whom.readerIn({ circles: now.circles, reader: sent.reader }, sent.chosen[0])
    state.set({ show: 'shared', circles: now.circles, things: gone, reader, answering: false, notAnswered: false })
    after.begin(gone)
  }

  async function isThem(yes: boolean): Promise<void> {
    const now = askingIn(state.now())
    const circleId = now && circleOf(now)
    if (!now?.reader || now.answering || !circleId) return
    state.set({ ...now, answering: true, notAnswered: false })
    const said = await whom.say(circleId, now.reader, yes)
    const then = askingIn(state.now())
    if (!then) return
    // It may have gone meanwhile.
    state.set(whom.answered(then, circleId, said))
    if (said && then.show === 'shared') await after.lookAgain()
  }

  return {
    now: state.now,
    watch: state.watch,
    open,
    stopSharing: after.stop,
    close() {
      after.close()
      recorder.close()
      reading.close()
      player.stop()
      for (const leave of watching.splice(0)) leave()
    },
    choose(circleId) {
      change((before) => ({ chosen: chosenAfter(before, circleId), trouble: null, notAllowed: [] }))
      lookInstead()
    },
    sendTo(to) {
      // Some circle has its letter already, so the others get the same.
      if (gone.length > 0) return
      change((before) => oneIfNeeded({ ...before, to, trouble: null, cityNeeded: [], notAllowed: [] }))
      lookInstead()
    },
    chooseReader(personId) {
      change((before) => ({ ...whom.choose(before, personId), trouble: null, cityNeeded: [] }))
    },
    isThem,
    write(words) {
      change(() => ({ words }))
    },
    record() {
      player.stop()
      return recorder.start()
    },
    stop: recorder.stop,
    playBack() {
      const heard = recorder.now()
      if (heard.is === 'recorded') void player.play('mine', heard.recording.audio)
    },
    quiet: player.stop,
    recordAgain() {
      player.stop()
      reading.forget()
      recorder.put(null)
    },
    add(some, kind) {
      change((before) => withFiles(before, some, kind))
      if (kind === 'page') reading.forget()
    },
    remove(key) {
      const now = state.now()
      if (now.show === 'writing' && now.files.some((one) => one.key === key && one.kind === 'page')) reading.forget()
      change(({ files }) => ({ files: files.filter((one) => one.key !== key) }))
    },
    chooseChild(forChild) {
      change(() => ({ forChild, trouble: null, notAllowed: [] }))
    },
    async allowChild() {
      const now = state.now()
      if (now.show !== 'writing' || now.sending || now.forChild === null) return
      const said = await sayYesTo(call, now.forChild, now.notAllowed)
      if (said?.ok) await send()
      else if (said) change(() => ({ trouble: postTrouble(said.error) }))
    },
    happenedIn(happened) {
      change(() => ({ happened }))
    },
    when(when) {
      change((before) => oneIfNeeded({ ...before, when, trouble: null }))
    },
    read(what) {
      wanted = what
      return begin()
    },
    async allowAi() {
      const said = await call('setConsent', { kind: 'ai_processing', granted: true })
      mayUseAi = said.ok
      if (said.ok) await begin()
      else change(() => ({ trouble: postTrouble(said.error) }))
    },
    send,
    async agree() {
      const agreed = await call('agree', {})
      if (agreed.ok) await send()
      else change(() => ({ trouble: postTrouble(agreed.error) }))
    },
  }

  async function begin(): Promise<void> {
    const now = state.now()
    if (now.show === 'writing') await reading.begin(toRead(now, wanted), mayUseAi)
  }
}
