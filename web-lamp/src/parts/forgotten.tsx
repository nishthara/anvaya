import { useState } from 'react'
import { useForgotten } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Field } from './fields'

/** Below the form for signing in. Nothing at all where no emails are sent. */
export function Forgotten() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useForgotten()
  const [email, setEmail] = useState('')
  const [wasSent, setWasSent] = useState(false)
  if (state.show === 'not_offered') return null
  if (state.show === 'sent') {
    return (
      <div className="plainly">
        <p role="status" lang={langs.forgotten.sent} data-step="forgotten.sent">
          {copy.forgotten.sent}
        </p>
        <button
          className="word"
          lang={langs.forgotten.again}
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
  const send = sending ? 'sending' : 'send'
  return (
    <details className="fold" open={wasSent}>
      <summary lang={langs.forgotten.open} data-step="sign-in.forgotten">
        {copy.forgotten.open}
      </summary>
      <form
        className="stack roomy"
        onSubmit={(event) => {
          event.preventDefault()
          void flow.ask(email)
        }}
      >
        <p lang={langs.forgotten.text}>{copy.forgotten.text}</p>
        <Field
          label={copy.signIn.email}
          type="email"
          autoComplete="username"
          required
          value={email}
          change={setEmail}
          step="forgotten.email"
        />
        <p role="alert" lang={trouble ? langs.forgotten.trouble[trouble] : undefined}>
          {trouble && copy.forgotten.trouble[trouble]}
        </p>
        <button
          className="press other"
          type="submit"
          disabled={sending}
          lang={langs.forgotten[send]}
          data-step="forgotten.send"
        >
          {copy.forgotten[send]}
        </button>
      </form>
    </details>
  )
}
