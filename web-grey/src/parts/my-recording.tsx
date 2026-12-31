import type { PlayerState, TellState } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Page } from './page'
import { PlayButton, SoundTrouble } from './sound'

interface MineProps {
  /** `what` is `mine`. */
  sound: PlayerState
  play: () => void
  stop: () => void
}

/** What they recorded, to hear it. */
export function MyRecording({ sound, play, stop }: MineProps) {
  const copy = useWords()
  return (
    <div className="card" data-step="answer.mine">
      <div className="row">
        <PlayButton sound={sound} what="mine" label={copy.recording.play} play={play} stop={stop} />
        <span className="grow">{copy.recording.play}</span>
      </div>
      <SoundTrouble sound={sound} what="mine" />
    </div>
  )
}

interface KeptProps {
  state: Extract<TellState, { show: 'closed' }>
  flow: { playBack: () => void; quiet: () => void }
}

/** The question isn't there for them any more, whatever the reason. What they told stays theirs. */
export function KeptHere({ state: { recorder, words, sound }, flow }: KeptProps) {
  const [{ words: copy, langs }] = useLanguage()
  const isSpoken = recorder.is === 'recorded'
  return (
    <Page title={copy.tell.words} back="/" className="for-elders">
      <p lang={isSpoken ? langs.tell.closed : langs.tell.trouble.not_open} data-step="answer.still-here">
        {isSpoken ? copy.tell.closed : copy.tell.trouble.not_open}
      </p>
      {isSpoken && <MyRecording sound={sound} play={flow.playBack} stop={flow.quiet} />}
      {words.trim() !== '' && <p className="card quote">{words}</p>}
    </Page>
  )
}
