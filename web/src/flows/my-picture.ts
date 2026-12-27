import type { MediaId } from '@anvaya/shared'
import type { Call, Result } from '../api/client'
import type { PutFile } from '../recording/outbox'
import { createFilesUp, FILE_TYPES } from './files-up'
import { hold } from './held'
import type { Flow } from './held'
import { troubleWith } from './page'
import type { PageTrouble, Refused } from './page'
import type { ProfileFlow } from './profile'

export type PictureTrouble = 'file_refused' | 'file_too_big' | 'too_many_files' | 'storage_full' | PageTrouble

/** `kept`: look at `me.check` too, because until it is fine others see the one from before. */
export type MyPictureState =
  { is: 'nothing' | 'working' | 'kept' | 'taken_away' } | { is: 'refused'; why: PictureTrouble }

export interface MyPictureFlow extends Flow<MyPictureState> {
  choose: (file: File) => Promise<void>
  /** At once, and for everybody. */
  takeAway: () => Promise<void>
}

const TROUBLE: Partial<Record<Refused, PictureTrouble>> = {
  file_type_refused: 'file_refused',
  file_too_big: 'file_too_big',
  too_many_files: 'too_many_files',
  storage_full: 'storage_full',
}
const refused = (error: Refused): MyPictureState => ({ is: 'refused', why: TROUBLE[error] ?? troubleWith(error) })

interface Needs {
  call: Call
  put: PutFile
  /** The one of the same page. What is saved there and here is one profile. */
  profile: Pick<ProfileFlow, 'now' | 'open'>
}

/** The picture beside somebody's own name. */
export function createMyPicture({ call, put, profile }: Needs): MyPictureFlow {
  const state = hold<MyPictureState>({ is: 'nothing' })

  /** The rest stays as it is kept by now, maybe by another phone. */
  async function keep(pictureId: MediaId | null): Promise<Result<unknown>> {
    const me = await call('seeProfile', {})
    if (!me.ok) return me
    const { name, language, city, timeZone } = me.data
    return call('updateProfile', { name, language, city, timeZone, pictureId })
  }

  async function does(what: () => Promise<Result<unknown>>, done: 'kept' | 'taken_away'): Promise<void> {
    const now = profile.now()
    const isSaving = now.show === 'profile' && now.doing === 'working'
    if (state.now().is === 'working' || isSaving) return
    state.set({ is: 'working' })
    const result = await what()
    // Also after a lost answer: it may have been kept.
    await profile.open()
    state.set(result.ok ? { is: done } : refused(result.error))
  }

  return {
    now: state.now,
    watch: state.watch,
    async choose(file) {
      if (!FILE_TYPES.picture.some((type) => type === file.type)) {
        if (state.now().is !== 'working') state.set({ is: 'refused', why: 'file_refused' })
        return
      }
      await does(async () => {
        const up = createFilesUp(call, put)
        const sent = await up.send([{ kind: 'picture', file, contentType: file.type }], 'me')
        return sent.ok ? keep(sent.data[0] ?? null) : sent
      }, 'kept')
    },
    takeAway: () => does(() => keep(null), 'taken_away'),
  }
}
