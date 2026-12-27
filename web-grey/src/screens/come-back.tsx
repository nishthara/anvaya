import { useEffect, useState } from 'react'
import { useRecovery } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Field } from '../parts/fields'
import { NotNow, Page } from '../parts/page'
import { RecoveryCode } from '../parts/passkey'
import { goTo } from '../router'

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
  const { canPasskey, isKnown, sending, trouble } = state
  if (!isKnown) return <NotNow show="loading" again={() => void flow.open()} />
  if (!canPasskey) {
    return (
      <Page title={copy.open} back="/">
        <p data-step="come-back.not-here">{copy.notHere}</p>
      </Page>
    )
  }
  return (
    <Page title={copy.open} back="/">
      <form
        className="col grow"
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
        <button className="big end" type="submit" disabled={sending} data-step="come-back.go">
          {sending ? copy.going : copy.go}
        </button>
      </form>
    </Page>
  )
}
