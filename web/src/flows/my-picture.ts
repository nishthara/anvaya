import type { MediaId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { PutFile } from '../recording/outbox'
import { createFilesUp } from './files-up'
import { hold } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble, Refused } from './page'
import type { ProfileFlow } from './profile'

/** `not_readable`: this phone can't open it, or can't make it small. It is never sent as it is. */
export type PictureTrouble =
  'not_readable' | 'file_refused' | 'file_too_big' | 'too_many_files' | 'storage_full' | PageTrouble

/** `kept`: look at `me.check` too, because until it is fine others see the one from before. */
export type MyPictureState =
  { is: 'nothing' | 'working' | 'kept' | 'taken_away' } | { is: 'refused'; why: PictureTrouble }

export interface MyPictureFlow extends Flow<MyPictureState> {
  open: () => Promise<void>
  close: () => void
  /** Only a small square of it leaves the phone. */
  choose: (photo: File) => Promise<void>
  /** At once, and for everybody. */
  takeAway: () => Promise<void>
}

const TROUBLE: Partial<Record<Refused, PictureTrouble>> = {
  file_type_refused: 'file_refused',
  file_too_big: 'file_too_big',
  too_many_files: 'too_many_files',
  storage_full: 'storage_full',
}
const whyNot = (error: Refused | 'not_readable'): PictureTrouble =>
  error === 'not_readable' ? error : (TROUBLE[error] ?? troubleWith(error))

type Done = Result<unknown> | { ok: false; error: 'not_readable' }

interface Needs {
  call: Call
  put: PutFile
  makeSmall: (photo: File) => Promise<Blob | null>
  /** The one of the same page. What is saved there and here is one profile. */
  profile: Pick<ProfileFlow, 'now' | 'open'>
}

/** The picture beside somebody's own name. */
export function createMyPicture({ call, put, makeSmall, profile }: Needs): MyPictureFlow {
  const state = hold<MyPictureState>({ is: 'nothing' })
  let isClosed = false

  /** The rest stays as it is kept by now, maybe by another phone. */
  async function keep(pictureId: MediaId | null): Promise<Result<unknown>> {
    const me = await call('seeProfile', {})
    if (!me.ok) return me
    const { name, language, city, timeZone } = me.data
    return call('updateProfile', { name, language, city, timeZone, pictureId })
  }

  async function does(what: () => Promise<Done>, done: 'kept' | 'taken_away'): Promise<void> {
    const now = profile.now()
    const isSaving = now.show === 'profile' && now.doing === 'working'
    if (state.now().is === 'working' || isSaving) return
    state.set({ is: 'working' })
    const result = await what()
    // Also after a lost answer: it may have been kept.
    if (!isClosed) await profile.open()
    state.set(result.ok ? { is: done } : { is: 'refused', why: whyNot(result.error) })
  }

  return {
    now: state.now,
    watch: state.watch,
    open() {
      isClosed = false
      return Promise.resolve()
    },
    /** What is on its way goes on. */
    close() {
      isClosed = true
    },
    choose: (photo) =>
      does(async () => {
        const file = await makeSmall(photo)
        if (!file) return { ok: false, error: 'not_readable' }
        const up = createFilesUp(call, put)
        const sent = await up.send([{ kind: 'picture', file, contentType: file.type }], 'me')
        return sent.ok ? keep(sent.data[0] ?? null) : sent
      }, 'kept'),
    takeAway: () => does(() => keep(null), 'taken_away'),
  }
}
