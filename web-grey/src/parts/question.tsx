import { asRead } from '../../../web/src/flows'
import type { GatheringPage, Part, useGathering } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Opens } from './calm'
import { CheckNote } from './check-note'
import { SeenFiles } from './files'
import { NotForMyChild, OutHere } from './out-of-gathering'
import { SomethingWrong } from './something-wrong'
import { PlayButton, SoundTrouble } from './sound'
import type { Out } from './taking-out'
import { ByAi } from './their-words'

interface QuestionProps {
  part: Part
  page: GatheringPage
  flow: ReturnType<typeof useGathering>[1]
  isOut: (how: Out) => void
}
export function Question({ part: { question }, page, flow, isOut }: QuestionProps) {
  const copy = useWords()
  if (!question) return null
  const { me, sound, doing } = page
  const again = () => void flow.open()
  const { id, hasAudio, forChild, check, opensAt } = question
  const { text } = asRead(question)
  const what = { kind: 'turn', id } as const
  return (
    <>
      <div className="card">
        <div className="row">
          {hasAudio && (
            <PlayButton
              sound={sound}
              what={id}
              label={copy.listen.hearQuestion}
              play={() => void flow.play(id)}
              stop={flow.quiet}
            />
          )}
          <p className={`grow ${text ? 'quote' : ''}`}>{text ?? copy.listen.spoken}</p>
        </div>
        <ByAi turn={question} />
        {forChild && <p className="small soft">{copy.forChild({ name: forChild.name })}</p>}
        <SoundTrouble sound={sound} what={id} />
        <SeenFiles turn={question} />
      </div>
      <SomethingWrong what={what} by={question.author} me={me} says="openQuestion" />
      <NotForMyChild turn={question} page={page} isOut={isOut} />
      <CheckNote check={check} forChild={forChild !== undefined} what={what} again={again} />
      <OutHere turn={question} page={page} again={again} />
      {opensAt !== undefined && (
        <Opens at={opensAt} isStopping={doing.is === 'working'} stop={() => void flow.stopQuestion(id)} />
      )}
    </>
  )
}
