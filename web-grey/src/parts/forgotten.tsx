import { useState } from 'react'
import type { ReactNode } from 'react'
import { useForgotten } from '../../../web/src/flows'
import type { ForgottenFlow, ForgottenState } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Field } from './fields'
import { OnceKnown } from './once-known'

/** Below the form for signing in, and above the other ways in. Nothing of its own where no emails are sent. */
export function Forgotten({ below }: { below?: ReactNode }) {
  const [state, flow] = useForgotten()
  return (
    <>
      <AskForNew state={state} flow={flow} />
      <OnceKnown is={state.show !== 'not_offered' || state.isKnown}>{below}</OnceKnown>
    </>
  )
}

function AskForNew({ state, flow }: { state: ForgottenState; flow: ForgottenFlow }) {
  const copy = useWords()
  const [email, setEmail] = useState('')
  const [wasSent, setWasSent] = useState(false)
  if (state.show === 'not_offered') return null
  if (state.show === 'sent') {
    return (
      <div className="card">
        <p role="status" data-step="forgotten.sent">
          {copy.forgotten.sent}
        </p>
        <button
          className="plain"
          onClick={() => {
            setWasSent(true)
            flow.again()
          }}
          data-step="forgotten.again"
        >
          {copy.forgotten.again}
        </button>
      </div>
    )
  }
  const { sending, trouble } = state
  return (
    <details open={wasSent}>
      <summary data-step="sign-in.forgotten">{copy.forgotten.open}</summary>
      <form
        className="col"
        onSubmit={(event) => {
          event.preventDefault()
          void flow.ask(email)
        }}
      >
        <p className="small soft">{copy.forgotten.text}</p>
        <Field
          label={copy.signIn.email}
          type="email"
          autoComplete="username"
          required
          value={email}
          change={setEmail}
          step="forgotten.email"
        />
        <p role="alert">{trouble && copy.forgotten.trouble[trouble]}</p>
        <button className="big quiet" type="submit" disabled={sending} data-step="forgotten.send">
          {sending ? copy.forgotten.sending : copy.forgotten.send}
        </button>
      </form>
    </details>
  )
}
