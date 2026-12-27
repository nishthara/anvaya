import type { CircleId, KeptWord } from '@anvaya/shared'
import { useOurWords } from '../../../web/src/flows'
import type { OurWords } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Mine } from '../parts/captions'
import { NotNow, Page } from '../parts/page'
import { PlayButton, SoundTrouble } from '../parts/sound'

type Flow = ReturnType<typeof useOurWords>[1]

/** Every word that somebody in the circle keeps. It never says who. */
export function OurWordsScreen({ circleId }: { circleId: CircleId }) {
  const { ourWords: copy } = useWords()
  const [state, flow] = useOurWords(circleId)
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { words, circle, doing } = state.data
  return (
    <Page title={copy.title} back={`/circles/${circleId}`} bar>
      <p className="soft">{words.length === 0 ? copy.none : circle}</p>
      <ul className="col">
        {words.map((word) => (
          <One key={word.id} word={word} page={state.data} flow={flow} />
        ))}
      </ul>
      <p role="alert">{doing.is === 'refused' && copy.trouble[doing.why]}</p>
    </Page>
  )
}

function One({ word, page: { sound, doing, isResting }, flow }: { word: KeptWord; page: OurWords; flow: Flow }) {
  const { ourWords: copy } = useWords()
  const { id, text, meaning, mine } = word
  return (
    <li className="card" data-step="words.one">
      <div className="row">
        <span className="grow">
          <b>{text}</b>
          {meaning !== null && (
            <>
              <br />
              <span className="small soft">
                {copy.meaning} {meaning}
              </span>
            </>
          )}
        </span>
        <PlayButton
          sound={sound}
          what={id}
          label={copy.hearOne({ word: text })}
          play={() => void flow.play(word)}
          stop={flow.quiet}
        />
      </div>
      <SoundTrouble sound={sound} what={id} />
      {mine && <Mine isWorking={doing.is === 'working'} isResting={isResting} letGo={() => void flow.letGo(id)} />}
    </li>
  )
}
