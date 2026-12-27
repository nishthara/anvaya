import type { CircleId, Turn } from '@anvaya/shared'
import { useState } from 'react'
import { lineAt, offWhile, useStoryWords } from '../../../web/src/flows'
import type { StoryWords, Words } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { SoundTrouble } from './sound'

interface CaptionsProps {
  story: Turn
  circleId: CircleId
  words: Words
  /** Where the story is, or null while it doesn't play. */
  atMs: number | null
  isMain: boolean
  /** Stops the story, so that a word can be heard. */
  quiet: () => void
}

/** Folded for what was added, so that nobody has to read a whole family to reach the end. */
export function Captions({ isMain, ...rest }: CaptionsProps) {
  const copy = useWords()
  if (isMain) return <Lines {...rest} />
  return (
    <details className="fold">
      <summary>{copy.gathering.words}</summary>
      <Lines {...rest} />
    </details>
  )
}

type LinesProps = Omit<CaptionsProps, 'isMain'>
function Lines({ words, ...rest }: LinesProps) {
  const copy = useWords()
  if (words.is !== 'ready') {
    return (
      <p role="status" data-step="listen.words">
        {copy.listen.words[words.is]}
      </p>
    )
  }
  return (
    <div className="stack" data-step="listen.words">
      <Written {...rest} words={words} />
      <p className="small soft">{words.lines.length === 0 ? copy.listen.noWords : copy.listen.byAi}</p>
    </div>
  )
}

type Ready = Extract<Words, { is: 'ready' }>
/** Each word can be tapped, and then it is heard and can be kept. */
function Written({ story, circleId, words: { lines, language }, atMs, quiet }: LinesProps & { words: Ready }) {
  const [state, flow] = useStoryWords(story.id, circleId)
  const page = state.show === 'ready' ? state.data : null
  const [tappedAt, setTappedAt] = useState<number | null>(null)
  const leave = () => {
    setTappedAt(null)
    flow.leave()
  }
  const meanings = new Map(story.understanding?.wordsWorthKeeping.map(({ word, meaning }) => [word, meaning]))
  const now = atMs === null ? -1 : lineAt(lines, atMs)
  // The lines have every word once, in the order they were said.
  const starts = lines.map((_, n) => lines.slice(0, n).reduce((all, line) => all + line.words.length, 0))
  return (
    <ol className="told">
      {lines.map((line, n) => {
        const from = starts[n] ?? 0
        const isHere = (at: number | null) => at !== null && at >= from && at < from + line.words.length
        return (
          <li key={from} aria-current={n === now || undefined}>
            <p className="said" lang={language}>
              <span>
                {line.words.map((word, inLine) => (
                  <Word
                    key={from + inLine}
                    text={word.text}
                    isSuggested={meanings.has(from + inLine)}
                    isOpen={page?.tapped?.at === from + inLine}
                    tap={() => {
                      quiet()
                      setTappedAt(from + inLine)
                      void flow.tap({ at: from + inLine, ...word })
                    }}
                  />
                ))}
              </span>
            </p>
            {line.translation && <p className="soft">{line.translation}</p>}
            {!page && isHere(tappedAt) && <NoCard show={state.show} />}
            {page?.tapped && isHere(page.tapped.at) && (
              <WordCard
                page={page}
                meaning={meanings.get(page.tapped.at) ?? null}
                language={language}
                flow={{ ...flow, leave }}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** After a tap, until the word opens, or when it can't. */
function NoCard({ show }: { show: ReturnType<typeof useStoryWords>[0]['show'] }) {
  const { loading, ourWords: copy } = useWords()
  if (show === 'ready') return null
  if (show === 'loading') {
    return (
      <p role="status" className="small soft">
        {loading}
      </p>
    )
  }
  return (
    <p role="alert" data-step="words.no-card">
      {copy.trouble[show === 'gone' ? 'not_found' : show]}
    </p>
  )
}

/** A suggested one is marked quietly. */
function Word({
  text,
  isSuggested,
  isOpen,
  tap,
}: Record<'isSuggested' | 'isOpen', boolean> & { text: string; tap: () => void }) {
  return (
    <>
      <button
        className={`spoken ${isSuggested ? 'suggested' : ''}`}
        aria-expanded={isOpen}
        onClick={tap}
        data-step={isSuggested ? 'words.suggested' : 'words.word'}
      >
        {text}
      </button>{' '}
    </>
  )
}

interface CardProps {
  page: StoryWords
  meaning: string | null
  language: string
  flow: ReturnType<typeof useStoryWords>[1]
}
function WordCard({ page: { tapped, circle, sound, doing }, meaning, language, flow }: CardProps) {
  const [{ words, langs }] = useLanguage()
  const copy = words.ourWords
  if (!tapped) return null
  const isWorking = doing.is === 'working'
  const { kept } = tapped
  const means = kept?.meaning ?? meaning
  return (
    <div role="group" aria-label={tapped.text} className="plainly" data-step="words.card">
      <div className="row">
        <b className="grow sign" lang={language}>
          {tapped.text}
        </b>
        <button className="choice" onClick={() => void flow.tap(tapped)} data-step="words.hear">
          {copy.hear}
        </button>
      </div>
      <SoundTrouble sound={sound} what={String(tapped.at)} />
      {means !== null && (
        <p>
          <span className="small soft">{copy.meaning}</span> {means}
        </p>
      )}
      {kept?.mine ? (
        <Mine isWorking={isWorking} letGo={() => void flow.letGo()} />
      ) : (
        <>
          <p className="small soft" lang={langs.ourWords.everybody}>
            {copy.everybody({ circle })}
          </p>
          <button className="press other" disabled={isWorking} onClick={() => void flow.keep()} data-step="words.keep">
            {copy.keep}
          </button>
        </>
      )}
      <p role="alert">{doing.is === 'refused' && copy.trouble[doing.why]}</p>
      <button className="word" onClick={flow.leave} data-step="words.close">
        {copy.close}
      </button>
    </div>
  )
}

/** What they keep themselves. */
export function Mine({
  isWorking,
  isResting = false,
  letGo,
}: {
  isWorking: boolean
  isResting?: boolean
  letGo: () => void
}) {
  const { ourWords: copy } = useWords()
  return (
    <div className="stack tight">
      <p role="status" data-step="words.kept">
        {copy.kept}
      </p>
      <span className="small soft">{copy.stays}</span>
      <button className="word" {...offWhile({ isWorking, isResting })} onClick={letGo} data-step="words.let-go">
        {copy.letGo}
      </button>
    </div>
  )
}
