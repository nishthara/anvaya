import { useLanguage, useWords } from '../copy'

interface WhichProps {
  isSpoken: boolean
  words: string
  isWriting: boolean
  sending: boolean
  /** What they typed is to go, so the recording is thrown away. */
  sendWords: () => void
}

/** Says something only when both are there, or the one that goes is out of sight. */
export function WhichGoes({ isSpoken, words, isWriting, sending, sendWords }: WhichProps) {
  const { tell } = useWords()
  const isTyped = words.trim() !== ''
  if (isSpoken ? !isTyped && !isWriting : isWriting) return null
  return (
    <>
      <p className="small soft" data-step="answer.which-goes">
        {isSpoken ? tell.recordingGoes : tell.wordsGo}
      </p>
      {isSpoken && isTyped && (
        <button className="plain" disabled={sending} onClick={sendWords} data-step="answer.words-instead">
          {tell.wordsInstead}
        </button>
      )}
    </>
  )
}

export function AboutAi({ isKnown }: { isKnown: boolean }) {
  const [{ words, langs }] = useLanguage()
  const part = isKnown ? 'aiKnown' : 'asTyped'
  return (
    <p className="small soft" lang={langs.tell[part]}>
      {words.tell[part]}
    </p>
  )
}
