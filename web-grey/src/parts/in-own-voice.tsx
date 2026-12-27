import { offWhile } from '../../../web/src/flows'
import { useLanguage } from '../copy'

/** `room`: nobody can see or tap it, but it takes its place, so nothing below moves when it comes. */
export type Own = 'offered' | 'room' | 'none'

export function ownOf(isOffered: boolean, hasRoom: boolean): Own {
  if (isOffered) return 'offered'
  return hasRoom ? 'room' : 'none'
}

interface InOwnVoiceProps {
  own: Own
  isOff: boolean
  isResting: boolean
  isBusy: boolean
  ask: () => void
}

/** Having one's own story read in a copy of one's own voice. It costs money. */
export function InOwnVoice({ own, isOff, isResting, isBusy, ask }: InOwnVoiceProps) {
  const [{ words: copy, langs }] = useLanguage()
  if (own === 'none') return null
  return (
    <div className={`col tight ${own === 'room' ? 'only-room' : ''}`} lang={langs.aloud.here.own}>
      <button
        className={`big quiet ${isBusy ? 'in-a-moment' : ''}`}
        {...offWhile({ isWorking: isOff || own === 'room', isResting })}
        onClick={ask}
        data-step="story.read-own"
      >
        {copy.aloud.here.own}
      </button>
      <span className="small soft middle">{copy.aloud.here.ownText}</span>
    </div>
  )
}
