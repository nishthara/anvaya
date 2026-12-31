import type { Circle, DownHere, Media } from '@anvaya/shared'
import { useState } from 'react'
import { useAskingBack, whatToAsk } from '../../../web/src/flows'
import { useLanguage } from '../copy'

interface Props {
  /** Of their own thing, one for each circle. */
  lines: DownHere[] | undefined
  circles: Pick<Circle, 'id' | 'name'>[]
  media: Pick<Media, 'kind'>[]
  /** Loads the thing again. */
  again: () => void
  isReply?: boolean
}

/** Why something of theirs isn't in a circle any more. It never says who, or that it may have been a parent. */
export function OutOfCircle({ lines = [], circles, media, again, isReply = false }: Props) {
  const text = isReply ? 'againReply' : media.some(({ kind }) => kind !== 'voice') ? 'again' : 'againWithout'
  return lines.map((line) => {
    const circle = circles.find(({ id }) => id === line.circleId)
    return circle && <Line key={line.id} line={line} circle={circle.name} text={text} again={again} />
  })
}

interface LineProps {
  line: DownHere
  circle: string
  /** How it can come back. */
  text: 'again' | 'againWithout' | 'againReply'
  again: () => void
}
function Line({ line, circle, text, again }: LineProps) {
  const [{ words: copy, langs }] = useLanguage()
  const words = copy.takenDown.mine
  return (
    <section className="card" lang={langs.takenDown.mine.text} data-step="out.line">
      <h2>{words.title({ circle })}</h2>
      {line.mayReturn ? (
        <p data-step="out.may-return">{words.mayReturn({ circle })}</p>
      ) : (
        <>
          <p>{words.text}</p>
          <p>{words[text]}</p>
          <AskBack line={line} again={again} />
        </>
      )}
    </section>
  )
}

function AskBack({ line, again }: Pick<LineProps, 'line' | 'again'>) {
  const [{ words: copy }] = useLanguage()
  const [{ doing, trouble }, flow] = useAskingBack(line.id)
  const [isSure, setIsSure] = useState(false)
  const words = copy.takenDown.mine
  const offers = whatToAsk(line)
  const isWorking = doing === 'working'
  const sure = () => {
    setIsSure(!isSure)
  }
  return (
    <>
      {line.admins !== 'not_asked' && <p data-step="out.admins">{words[line.admins]}</p>}
      <TroubleNote why={trouble} />
      {offers.them && (
        <>
          <p data-step="out.before">{words.beforeThem}</p>
          <button
            className="big quiet"
            disabled={isWorking}
            onClick={() => void flow.ask().then(again)}
            data-step="out.ask"
          >
            {words.ask}
          </button>
        </>
      )}
      {/* Where the button was, so that the next one doesn't move under a finger. */}
      {line.hasAsked && (
        <p role="status" className="where-a-button-was" data-step="out.asked">
          {words.asked}
        </p>
      )}
      {offers.admins && !isSure && (
        <button className="plain" disabled={isWorking} onClick={sure} data-step="out.ask-admins">
          {words.askAdmins}
        </button>
      )}
      {offers.admins && isSure && (
        <div role="group" aria-label={words.askAdmins} className="col">
          <p>{words.before}</p>
          <button
            className="big"
            disabled={isWorking}
            onClick={() => void flow.askAdmins().then(again)}
            data-step="out.yes-ask-admins"
          >
            {words.yes}
          </button>
          <button className="plain" onClick={sure}>
            {copy.calm.share.no}
          </button>
        </div>
      )}
    </>
  )
}

function TroubleNote({ why }: { why: ReturnType<typeof useAskingBack>[0]['trouble'] }) {
  const [{ words, langs, tag }] = useLanguage()
  return (
    <p role="alert" lang={why ? (langs.takenDown.mine.trouble[why] ?? tag) : undefined}>
      {why && words.takenDown.mine.trouble[why]}
    </p>
  )
}
