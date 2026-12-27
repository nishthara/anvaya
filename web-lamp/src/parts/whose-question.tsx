import type { WhoseChild } from '@anvaya/shared'
import { offWhile } from '../../../web/src/flows'
import type { useWhoseChild } from '../../../web/src/flows'
import { useLanguage } from '../copy'

type Flow = ReturnType<typeof useWhoseChild>[1]

/** For whoever is asked whether a child is really the child of the one who says so. The paper is only there with something on it. */
export function WhoseQuestions({ whose: [state, flow] }: { whose: ReturnType<typeof useWhoseChild> }) {
  const [{ words: copy, langs }] = useLanguage()
  if (state.show !== 'ready') return null
  const { questions, isAnswered, isWorking, isResting, trouble } = state.data
  const { thanks, trouble: why } = copy.whose
  if (questions.length === 0 && !isAnswered && !trouble) return null
  return (
    <div className="on-paper">
      {questions.map((question) => (
        <Question key={question.id} question={question} isWorking={isWorking} isResting={isResting} flow={flow} />
      ))}
      {trouble && (
        <p role="alert" lang={langs.whose.trouble[trouble]}>
          {why[trouble]}
        </p>
      )}
      {isAnswered && (
        <p role="status" lang={langs.whose.thanks} data-step="whose.thanks">
          {thanks}
        </p>
      )}
    </div>
  )
}

interface QuestionProps {
  question: WhoseChild
  isWorking: boolean
  isResting: boolean
  flow: Flow
}
function Question({ question: { id, child: name, circle, askedBy }, isWorking, isResting, flow }: QuestionProps) {
  const [{ words: copy, langs }] = useLanguage()
  const words = copy.whose
  const who = askedBy.name ?? copy.somebody
  return (
    <section className="plainly" lang={langs.whose.text} data-step="whose.question">
      <h2>{words.title({ who, name })}</h2>
      <p>{words.text({ circle: circle.name, name })}</p>
      <p>{words.no}</p>
      <p>{words.once}</p>
      {/* Both look the same, so that no answer seems the right one. */}
      <button
        className="press other"
        {...offWhile({ isWorking, isResting })}
        onClick={() => void flow.answer(id, true)}
        data-step="whose.yes"
      >
        {words.yes({ who })}
      </button>
      <button
        className="press other"
        {...offWhile({ isWorking, isResting })}
        onClick={() => void flow.answer(id, false)}
        data-step="whose.not"
      >
        {words.not}
      </button>
    </section>
  )
}
