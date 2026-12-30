import type { Result } from '../api/client'
import { createAfterSharing } from './after-sharing'
import { createAsChosen } from './as-chosen'
import { createFilesUp } from './files-up'
import { childrenFor, sayYesTo, whyNotSent } from './for-child'
import { troubleWith } from './page'
import { createPlayer } from './player'
import type { PostingFlow, PostingNeeds } from './posting-flow'
import { holdPosting } from './posting-held'
import { chosenAfter, filesOf, isPost, isReadyToPost, oneIfNeeded, whatGoes, withFiles } from './posting-state'
import { askingIn, circleOf, nobodyIn, placeOf, readerOf, toRead } from './posting-state'
import { postTrouble } from './post-trouble'
import type { PostTrouble } from './post-trouble'
import type { Readable, Writing } from './posting-state'
import { createReading } from './reading'
import { createRecorder } from './recorder'
import { createSharing, newSendId, sendAsOf } from './sharing'
import type { SendAs, Shared, Written } from './sharing'
import { together } from './together'
import { TO_EVERYBODY } from './whom'

export function createPosting({ call, put, listen, sound, start = {} }: PostingNeeds): PostingFlow {
  const { state, whom, writing, change, changeIt, isSending, pickAnew } = holdPosting(call)
  const filesUp = createFilesUp(call, put)
  const sharing = createSharing(call)
  const after = createAfterSharing(call)
  const player = createPlayer(sound)
  let secondsAllowed = 0
  const recorder = createRecorder(() => secondsAllowed, listen)
  let mayUseAi = false
  let wanted: Readable = 'voice'
  let gone: Shared[] = []
  /** The same until something went, so what did arrive without an answer never goes twice. */
  let sendId = newSendId()
  let watching: (() => void)[] = []

  const reading = createReading({
    call,
    files: filesUp,
    isSending,
    into: () => {
      const now = writing()
      return now ? placeOf(now, now.chosen[0]) : ''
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
    const { onlyMe = false } = start
    const chosen = circles.map(({ id }) => id).filter((id) => id === start.circleId)
    const first = whom.seen(
      oneIfNeeded({
        ...{ show: 'writing', me, circles, onlyMe, chosen, words: '', files: [], happened: null },
        ...{ recorder: recorder.now(), secondsAllowed, when: { is: 'now' }, reading: { is: 'none' } },
        ...{ ...forOne, ...TO_EVERYBODY, ...(start.personId !== undefined && { to: 'one' }) },
        ...{ sending: false, trouble: null, cityNeeded: [], sentTo: [], sound: player.now() },
        typesOutPages: limits.typesOutPages === true,
      }),
    )
    state.set(await whom.begin(first, start.personId))
  }

  async function send(): Promise<void> {
    const now = writing()
    if (!now || now.sending || !isReadyToPost(now)) return
    const sendAs = sendAsOf(now.when)
    if (!sendAs) {
      change(() => ({ trouble: 'wrong_day' }))
      return
    }
    asChosen.press()
    player.stop()
    change(() => ({ sending: true, trouble: null, cityNeeded: [], notAllowed: [] }))
    const refused = await (isPost(now) ? post(now) : letters(now, sendAs))
    if (refused) await stay(refused, now)
    else showShared(now)
  }

  const asChosen = createAsChosen<PostTrouble>({
    ...{ isSending, send, troubleOf: postTrouble },
    chosen() {
      const now = writing()
      return now && isReadyToPost(now) ? [...whatGoes(now), reading.draft()?.id] : null
    },
    change(more) {
      // They have said their yes by then, so it isn't asked for once more.
      change(() => (more.trouble === null ? { ...more, notAllowed: [] } : more))
      if (more.sending === false) reading.letIn()
    },
  })

  type No = Extract<Result<unknown>, { ok: false }>
  async function stay({ error, people = [] }: No, now: Writing): Promise<void> {
    const { forChild, chosen, me, to, reader } = now
    const isAboutThem = error === 'said_not_them' || error === 'you_blocked_them'
    if (isAboutThem) change(({ circles }) => ({ circles: whom.refused({ ...now, circles }, error) }))
    const isChild = error === 'child_not_allowed_here' && forChild !== null
    const personId = to === 'one' ? reader?.personId : undefined
    const notAllowed = isChild ? await whyNotSent(call, { childId: forChild, me: me.id }, chosen, personId) : []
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
    reading.letIn()
  }

  async function post(now: Writing) {
    return share(now, placeOf(now), (written) => sharing.post(written, now.chosen))
  }

  async function letters(now: Writing, sendAs: SendAs) {
    const to = readerOf(now)
    const notThere = new Set([...gone.flatMap(({ circleIds }) => circleIds), ...nobodyIn(now)])
    for (const circleId of now.chosen.filter((id) => !notThere.has(id))) {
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
    const written = { text: words.trim() || null, mediaIds: sent.data, happened, forChild, textFrom: reading.wrote() }
    const shared = await go({ ...written, draftId: draft?.id ?? null, sendId })
    if (!shared.ok) return shared
    gone = [...gone, shared.data]
    sendId = newSendId()
    return null
  }

  function showShared(sent: Writing): void {
    const now = writing()
    if (!now) return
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
      pickAnew((before) => ({ onlyMe: false, chosen: chosenAfter(before, circleId) }))
    },
    keepForMe() {
      if (gone.length === 0) pickAnew(({ onlyMe }) => ({ onlyMe: !onlyMe }))
    },
    sendTo(to) {
      // Some circle has its letter already, so the others get the same.
      if (gone.length > 0) return
      pickAnew(() => ({ to }))
    },
    chooseReader(personId) {
      pickAnew((before) => whom.choose(before, personId))
    },
    isThem,
    write(words) {
      if (words.trim() === '' && !isSending()) reading.emptied()
      changeIt(() => ({ words }))
    },
    async record() {
      if (!writing() || isSending()) return
      player.stop()
      await recorder.start()
    },
    stop: recorder.stop,
    playBack() {
      const heard = recorder.now()
      if (heard.is === 'recorded') void player.play('mine', heard.recording.audio)
    },
    quiet: player.stop,
    recordAgain() {
      if (isSending()) return
      player.stop()
      reading.forget()
      recorder.put(null)
    },
    add(some, kind) {
      if (isSending()) return
      change((before) => withFiles(before, some, kind))
      if (kind === 'page') reading.forget()
    },
    remove(key) {
      if (isSending()) return
      if (writing()?.files.some((one) => one.key === key && one.kind === 'page')) reading.forget()
      change(({ files }) => ({ files: files.filter((one) => one.key !== key) }))
    },
    chooseChild(forChild) {
      pickAnew(() => ({ forChild }))
    },
    async allowChild() {
      const now = writing()
      if (!now?.forChild) return
      const { forChild, notAllowed } = now
      await asChosen.after(() => sayYesTo(call, forChild, notAllowed))
    },
    happenedIn(happened) {
      changeIt(() => ({ happened }))
    },
    when(when) {
      pickAnew(() => ({ when }))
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
    agree: () => asChosen.after(() => call('agree', {})),
    signedIn: asChosen.signedIn,
  }

  async function begin(): Promise<void> {
    const now = writing()
    if (now && !now.sending) await reading.begin(toRead(now, wanted), mayUseAi)
  }
}
