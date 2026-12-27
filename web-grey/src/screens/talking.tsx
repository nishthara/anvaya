import { useEffect, useRef } from 'react'
import { useHelper } from '../../../web/src/flows'
import type { HelperFlow, HelperState, Talking } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import type { Said } from '../copy'
import { Icon } from '../parts/icons'
import { MayAi } from '../parts/may-ai'
import { NotNow, Page } from '../parts/page'
import { OtherWays, Understood } from '../parts/understood'

/** For whoever finds screens hard: press, and say it. What it can do, every other page can do too. */
export function TalkingScreen() {
  const copy = useWords()
  const [state, flow] = useHelper()
  if (state.show === 'here') return <Talks state={state} flow={flow} />
  if (state.show === 'may_we') return <MayWe state={state} flow={flow} />
  if (state.show !== 'off') return <NotNow show={state.show} again={() => void flow.open()} />
  return (
    <Page title={copy.talking.title} back="/" className="for-elders">
      <p data-step="talking.off">{copy.talking.off}</p>
      <OtherWays />
    </Page>
  )
}

function MayWe({ state, flow }: { state: Extract<HelperState, { show: 'may_we' }>; flow: HelperFlow }) {
  const [{ words: copy, langs }] = useLanguage()
  return (
    <Page title={copy.talking.title} back="/" className="for-elders">
      <p lang={langs.talking.mayWe}>{copy.talking.mayWe}</p>
      <p className="small" lang={langs.talking.about}>
        {copy.talking.about}
      </p>
      <MayAi
        allowed={state.answer}
        choose={(allowed) => void flow.allowAi(allowed)}
        part="talking"
        isOff={state.isWorking}
      />
      <p role="alert">{state.trouble && copy.talking.trouble[state.trouble === 'offline' ? 'offline' : 'failed']}</p>
      {state.answer === false && <OtherWays />}
    </Page>
  )
}

function Talks({ state, flow }: { state: Talking; flow: HelperFlow }) {
  const [{ words: copy, langs }] = useLanguage()
  const { talking } = copy
  const { says, trouble } = state
  return (
    <Page title={talking.title} back="/" className="for-elders">
      <div role="status" className="col">
        {trouble && <p data-step="talking.trouble">{talking.trouble[trouble]}</p>}
        {says !== null && (
          <p className="quote" lang={languageOf(says)} data-step="talking.says">
            {says}
          </p>
        )}
      </div>
      {says === null && !trouble && <First />}
      <ToTapAndPress state={state} flow={flow} />
      <p className="small soft middle" lang={langs.talking.about}>
        {talking.about}
      </p>
    </Page>
  )
}

/** Once there is something to tap, that comes first, and the big button is smaller and below it. */
function ToTapAndPress({ state: { is, trouble, offer }, flow }: { state: Talking; flow: HelperFlow }) {
  const isOffered = offer.is !== 'nothing' || trouble !== null
  const toTap = useInSight(isOffered ? (trouble ?? offer) : null)
  return (
    <>
      {isOffered && (
        <div ref={toTap} className="to-tap">
          {trouble ? <OtherWays /> : <Understood offer={offer} choose={(personId) => void flow.choose(personId)} />}
        </div>
      )}
      <div className={`col middle end ${isOffered ? 'steps-back' : ''} ${isOffered && !STAYS[is] ? '' : 'in-sight'}`}>
        <TheButton is={is} press={() => void flow.press()} />
      </div>
    </>
  )
}

/** While it listens she has to be able to stop it, wherever she is. Otherwise it lies on nothing that she could tap. */
const STAYS: Record<Talking['is'], boolean> = {
  ...{ ready: false, greeting: false, answering: false },
  ...{ opening: true, listening: true, thinking: true },
}

/** Whatever is new to tap comes into sight by itself, and the button to press with it where both have room. */
function useInSight(what: unknown) {
  const toTap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (what === null) return
    toTap.current?.nextElementSibling?.scrollIntoView({ block: 'nearest' })
    toTap.current?.scrollIntoView({ block: 'nearest' })
  }, [what])
  return toTap
}

/** Before anything was said, so no name is in it. */
function First() {
  const { talking } = useWords()
  return (
    <div className="col">
      <p className="quote">{talking.first}</p>
      <p className="small soft">{talking.forExample}</p>
      <ul className="col tight">
        {talking.examples.map((example) => (
          <li key={example}>“{example}”</li>
        ))}
      </ul>
    </div>
  )
}

/** One after the other, also by itself after the hello. */
const SAYS = ['ready', 'greeting', 'opening', 'listening', 'thinking'] as const

/** All that it may say has its room from the start, so the button stays where it is while somebody is about to press it. */
function TheButton({ is, press }: { is: Talking['is']; press: () => void }) {
  const copy = useWords()
  const isListening = is === 'listening'
  const isBusy = is === 'thinking' || is === 'opening'
  return (
    <>
      <button
        className={`round ${isListening ? 'listening' : ''}`}
        aria-label={isListening ? copy.talking.stop : copy.talking.press}
        aria-disabled={isBusy}
        onClick={press}
        data-step={isListening ? 'talking.stop' : 'talking.press'}
      >
        <Icon name={isListening ? 'stop' : 'microphone'} />
      </button>
      <div role="status" data-step={`talking.${is}`}>
        <div className="one-place">
          <b>{wordsFor(is, copy)}</b>
          {SAYS.map((other) => (
            <b key={other} className="only-room" aria-hidden>
              {wordsFor(other, copy)}
            </b>
          ))}
        </div>
        <p className={`small soft ${isListening ? '' : 'only-room'}`}>{copy.talking.listeningNote}</p>
      </div>
    </>
  )
}

function wordsFor(is: Talking['is'], { talking, recording }: Said): string {
  return {
    ...{ ready: talking.press, greeting: talking.greeting, answering: talking.greeting },
    ...{ opening: recording.asking, listening: talking.listening, thinking: talking.thinking },
  }[is]
}

/** It answers in Tamil or in English, whatever the page is in. A name in it may be in other letters. */
function languageOf(says: string): 'ta' | 'en' {
  const tamil = says.match(/\p{Script=Tamil}/gu)?.length ?? 0
  return tamil > says.length / 3 ? 'ta' : 'en'
}
