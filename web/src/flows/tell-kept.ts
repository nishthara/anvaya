import type { PersonId, SendId, ThreadId } from '@anvaya/shared'
import type { Recording } from '../recording/microphone'
import type { DraftStore } from '../recording/outbox'
import { inMemoryIfNeeded } from './drafts'
import { newSendId } from './sharing'

export interface Typed {
  words: string
}

const ofThem = (me: PersonId) => `tell-${me}-`
const typedAs = (key: string) => `typed-${key}`
/** How everything is named that this person has recorded or typed here: its beginnings. */
export const allUnsentOf = (me: PersonId) => [ofThem(me), typedAs(ofThem(me))]

/** What somebody has recorded or typed for one question, on their phone until it has arrived. */
export function createTellKept(recordings: DraftStore, typing: DraftStore<Typed>, threadId: ThreadId) {
  const [spoken, typed] = [inMemoryIfNeeded(recordings), inMemoryIfNeeded(typing)]
  /** Under their own name, so nobody else who signs in on this phone finds it. */
  let key = ''
  let last: Recording | null = null
  /**
   * The same whenever this is sent again, so what did arrive is known. A page that opens anew begins anew: it only
   * offers to send while there is no story, and the backend takes one story at most.
   */
  let [sendId, isTried] = [newSendId(), false]
  /** One after the other, so that the last letter they typed is the last that is kept. */
  let saving: Promise<void> = Promise.resolve()

  const keepWords = (words: string) => {
    saving = saving.then(() => (words.trim() === '' ? typed.remove(typedAs(key)) : typed.save(typedAs(key), { words })))
  }
  const forgetWords = () => (saving = saving.then(() => typed.remove(typedAs(key))))

  return {
    keepWords,
    /** With every press on "send". `wasTried` is whether there was one before with the same id. */
    tries(): { sendId: SendId; wasTried: boolean } {
      const wasTried = isTried
      isTried = true
      return { sendId, wasTried }
    },
    /** Only once it is known that nothing is there under the id from before. */
    startAnew(): void {
      ;[sendId, isTried] = [newSendId(), false]
    },
    async load(me: PersonId): Promise<{ recording: Recording | null; words: string }> {
      key = `${ofThem(me)}${threadId}`
      const [draft, before] = await Promise.all([spoken.load(key), typed.load(typedAs(key))])
      last = draft && { audio: draft.recording, contentType: draft.contentType }
      return { recording: last, words: before?.words ?? '' }
    },
    keepRecording(recording: Recording): void {
      if (recording === last) return
      last = recording
      const { audio, contentType } = recording
      // Nothing is sent by itself from here, so what they say about AI isn't kept with it.
      void spoken.save(key, { recording: audio, contentType, aiAllowed: false, uploadedAs: null })
    },
    forgetRecording: () => spoken.remove(key),
    forgetWords,
    async forget(): Promise<void> {
      await Promise.all([spoken.remove(key), forgetWords()])
    },
  }
}
