import { useEffect, useState } from 'react'
import { useRecovery } from '../../../web/src/flows'
import { goTo } from '../../../web-grey/src/router'
import { useWords } from '../copy'
import { Field } from '../parts/fields'
import { Page } from '../parts/page'
import { RecoveryCode } from '../parts/passkey'

/** With the recovery code on paper, for somebody who has no other way in. */
export function ComeBackScreen() {
  const { comeBack: copy } = useWords()
  const [state, flow] = useRecovery()
  const [code, setCode] = useState('')
  const isIn = state.show === 'signed_in'
  useEffect(() => {
    if (isIn) goTo('/', { instead: true })
  }, [isIn])
  if (state.show === 'signed_in') return null
  if (state.show === 'recovery_code') return <RecoveryCode code={state.code} done={flow.writtenDown} />
  const { canPasskey, sending, trouble } = state
  if (!canPasskey) {
    return (
      <Page title={copy.open} back="/" quiet>
        <p className="large" data-step="come-back.not-here">
          {copy.notHere}
        </p>
      </Page>
    )
  }
  return (
    <Page title={copy.open} back="/">
      <form
        className="stack roomy wide"
        onSubmit={(event) => {
          event.preventDefault()
          void flow.use(code)
        }}
      >
        <Field
          label={copy.label}
          hint={copy.hint}
          required
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={code}
          change={setCode}
          step="come-back.code"
        />
        <p role="alert" data-step="come-back.trouble">
          {trouble && copy.trouble[trouble]}
        </p>
        <button className="press" type="submit" disabled={sending} data-step="come-back.go">
          {sending ? copy.going : copy.go}
        </button>
      </form>
    </Page>
  )
}
