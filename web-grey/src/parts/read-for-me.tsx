import type { Readable, ReadingState, ReadingTrouble } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { StillSending } from './sending'
import { SignInForm } from './sign-in-form'

interface ReadForMeProps {
  reading: ReadingState
  way: 'say' | 'page'
  flow: { read: (what: Readable) => Promise<void>; allowAi: () => Promise<void> }
}

/** AI writes it down or types it out, only when they ask for it. */
export function ReadForMe(props: ReadForMeProps) {
  const { is } = props.reading
  if (is === 'none' || is === 'may_we') return <Says {...props} />
  return (
    <div className="same-place">
      <AsHigh way={props.way} />
      <div className="col">
        <Says {...props} />
      </div>
    </div>
  )
}

/** Keeps the room that the answer needs, whichever it is, so what stands below doesn't move when it comes. */
function AsHigh({ way }: { way: 'say' | 'page' }) {
  const { post } = useWords()
  return (
    <>
      <div className="card" aria-hidden>
        <p>{post.check.pages}</p>
        <p>
          {post.doubtful}
          <br />
          &nbsp;
        </p>
        <p>{post.leftOut.more}</p>
      </div>
      <div className="col" aria-hidden>
        <p>{post.notRead.failed}</p>
        <span className="big quiet">{post.read[way]}</span>
        <p className="small soft">{post.readNote}</p>
      </div>
    </>
  )
}

function Says({ reading, way, flow }: ReadForMeProps) {
  const [{ words: copy, langs }] = useLanguage()
  switch (reading.is) {
    case 'sending':
    case 'waiting':
      return (
        <>
          <p role="status">{copy.post.reading}</p>
          <StillSending />
        </>
      )
    case 'ready': {
      const howMany = reading.doubtful.length === 1 ? 'one' : 'more'
      return (
        <div className="card" role="status">
          <p>{copy.post.check[reading.from]}</p>
          {reading.doubtful.length > 0 && (
            <>
              <p>
                {copy.post.doubtful} <b>{reading.doubtful.join(', ')}</b>
              </p>
              <p lang={langs.post.leftOut[howMany]}>{copy.post.leftOut[howMany]}</p>
            </>
          )}
        </div>
      )
    }
    case 'may_we':
      return (
        <div className="card">
          <p lang={langs.post.mayWe}>{copy.post.mayWe}</p>
          <button
            className="big quiet"
            onClick={() => void flow.allowAi()}
            lang={langs.post.yes}
            data-step="post.allow-ai"
          >
            {copy.post.yes}
          </button>
        </div>
      )
    case 'none':
      return <Read way={way} flow={flow} />
    case 'failed':
      return <Read way={way} flow={flow} why={reading.why} />
  }
}

function Read({ way, flow, why }: Omit<ReadForMeProps, 'reading'> & { why?: ReadingTrouble }) {
  const copy = useWords()
  return (
    <div className="col">
      <p role="alert">{why && copy.post.notRead[why]}</p>
      {why === 'signed_out' && <SignInForm done={() => void flow.read(way === 'say' ? 'voice' : 'page')} />}
      <button
        className="big quiet"
        onClick={() => void flow.read(way === 'say' ? 'voice' : 'page')}
        data-step="post.read"
      >
        {copy.post.read[way]}
      </button>
      <p className="small soft">{copy.post.readNote}</p>
    </div>
  )
}
