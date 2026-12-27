import type { WhoseChild, WhoseChildId } from '@anvaya/shared'
import { useState } from 'react'
import { useWhoseChild } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { cameThen, useAtFirst } from './at-first'
import type { AtFirst, Came } from './at-first'

type Asked = ReturnType<typeof useWhoseChild>

/** What a page has to know to show them where nothing moves under a finger. */
export interface Whose extends AtFirst<WhoseChildId> {
  asked: Asked
}

export function useWhose(): Whose {
  const asked = useWhoseChild()
  return { asked, ...useAtFirst(asked[0], ({ questions }) => questions.map(({ id }) => id)) }
}

/** For whoever is asked whether a child is really the child of the one who says so. */
export function WhoseQuestions({ whose: { asked, atFirst }, came }: { whose: Whose; came: Came }) {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = asked
  /** What became of an answer is said where it was given. */
  const [isHere, setIsHere] = useState(false)
  if (state.show !== 'ready') return null
  const { isAnswered, isWorking, trouble } = state.data
  const questions = state.data.questions.filter(({ id }) => cameThen(atFirst, id) === came)
  const { thanks, trouble: why } = copy.whose
  return (
    <>
      {questions.map((question) => (
        <Question
          key={question.id}
          question={question}
          isWorking={isWorking}
          answer={(isTheirs) => {
            setIsHere(true)
            void flow.answer(question.id, isTheirs)
          }}
        />
      ))}
      {isHere && trouble && (
        <p role="alert" lang={langs.whose.trouble[trouble]}>
          {why[trouble]}
        </p>
      )}
      {isHere && isAnswered && (
        <p role="status" lang={langs.whose.thanks} data-step="whose.thanks">
          {thanks}
        </p>
      )}
    </>
  )
}

interface QuestionProps {
  question: WhoseChild
  isWorking: boolean
  answer: (isTheirs: boolean) => void
}
function Question({ question: { child: name, circle, askedBy }, isWorking, answer }: QuestionProps) {
  const [{ words: copy, langs }] = useLanguage()
  const words = copy.whose
  const who = askedBy.name ?? copy.somebody
  return (
    <section className="card outlined" lang={langs.whose.text} data-step="whose.question">
      <h2>{words.title({ who, name })}</h2>
      <p>{words.text({ circle: circle.name, name })}</p>
      <p>{words.no}</p>
      <p>{words.once}</p>
      {/* Both look the same, so that no answer seems the right one. */}
      <button
        className="big quiet"
        disabled={isWorking}
        onClick={() => {
          answer(true)
        }}
        data-step="whose.yes"
      >
        {words.yes({ who })}
      </button>
      <button
        className="big quiet"
        disabled={isWorking}
        onClick={() => {
          answer(false)
        }}
        data-step="whose.not"
      >
        {words.not}
      </button>
    </section>
  )
}
