import { DecisionReason } from '@anvaya/shared'
import { useState } from 'react'
import { closableFor, isStillOpen } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import type { AdminCaseProps } from './admin-case'
import { AdminClosing } from './admin-closing'

/** Letting it be seen needs a look, and so does closing what others can see. Keeping it closed is always safe. */
export function AdminDecide({ state, flow }: AdminCaseProps) {
  const [{ words: copy }] = useLanguage()
  const [reason, setReason] = useState<DecisionReason>()
  const { one, evidence, isWorking } = state
  const { notYours, leaveOpen, closeForAll } = copy.admin
  const isOpen = isStillOpen(one)
  const mayClose = !isOpen || evidence !== null
  const { open, closed } = isOpen ? { open: leaveOpen, closed: closeForAll } : copy.admin
  const hasMore = one.closures.length > 0 || closableFor(one).length > 0
  if (!one.mayDecide) return <p>{notYours}</p>
  return (
    <>
      <WhichOfTheTwo one={one} />
      <Reason chosen={reason} choose={setReason} />
      <div className="col">
        {mayClose && (
          <button
            className="big"
            disabled={isWorking}
            onClick={() => void flow.decide('closed', reason)}
            data-step="admin.closed"
          >
            {closed}
          </button>
        )}
        {evidence && (
          <button
            className="big quiet"
            disabled={isWorking}
            onClick={() => void flow.decide('open', reason)}
            data-step="admin.open"
          >
            {open}
          </button>
        )}
      </div>
      {/* Nobody reported anybody there, so there is nobody to close. */}
      {one.why !== 'taken_down' && hasMore && (
        <AdminClosing
          state={state}
          flow={flow}
          reason={reason}
          done={() => {
            setReason(undefined)
          }}
        />
      )}
    </>
  )
}

/** A name and the picture beside it both stand there, and only one of them is asked about. */
function WhichOfTheTwo({ one: { part, decision, yesOpensAll, needsBoth } }: Pick<AdminCaseProps['state'], 'one'>) {
  const [{ words: copy }] = useLanguage()
  if (part === null || decision !== 'waiting') return null
  return (
    <>
      <p data-step="admin.part">{copy.admin.part[part]}</p>
      {yesOpensAll && <p data-step="admin.yes-opens-all">{copy.admin.yesOpensAll}</p>}
      {needsBoth && <p data-step="admin.needs-both">{copy.admin.did.needs_both}</p>}
    </>
  )
}

interface ReasonProps {
  chosen: DecisionReason | undefined
  choose: (reason: DecisionReason | undefined) => void
}

/** Nobody has to. A second tap takes it away again. */
function Reason({ chosen, choose }: ReasonProps) {
  const [{ words: copy }] = useLanguage()
  const words = copy.admin.reasonOf
  return (
    <details className="help">
      <summary data-step="admin.reasons">{words.title}</summary>
      <div className="col">
        <p className="small soft">{words.text}</p>
        <div className="chips" role="group" aria-label={words.title}>
          {DecisionReason.options.map((one) => (
            <button
              key={one}
              className="chip"
              aria-pressed={chosen === one}
              onClick={() => {
                choose(chosen === one ? undefined : one)
              }}
              value={one}
              data-step="admin.reason"
            >
              {words[one]}
            </button>
          ))}
        </div>
      </div>
    </details>
  )
}
