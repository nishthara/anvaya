import { useState } from 'react'
import { useCloseAccount } from '../../../web/src/flows'
import type { CloseAccountPage } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Field } from '../parts/fields'
import { NotNow, Page } from '../parts/page'
import { Link } from '../router'

/** Says all that goes, and only then asks for the password or passkey. */
export function CloseAccountScreen() {
  const { closeAccount: copy, sent } = useWords()
  const [state, flow] = useCloseAccount()
  if (state.show === 'closed') {
    return (
      <Page title={copy.closed}>
        <Link to="/" className="big end" data-step="account.closed">
          {sent.done}
        </Link>
      </Page>
    )
  }
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  return <Ready page={state.data} close={(password) => void flow.closeAccount(password)} />
}

function Ready({ page, close }: { page: CloseAccountPage; close: (password: string) => void }) {
  const [{ words, langs }] = useLanguage()
  const [password, setPassword] = useState('')
  const copy = words.closeAccount
  const { provesBy, nobodyElseRuns, isWorking, trouble } = page
  if (nobodyElseRuns.length > 0) {
    return (
      <Page title={copy.open} back="/me">
        <p data-step="account.nobody-else">{copy.nobodyElseRuns({ circles: nobodyElseRuns.join(', ') })}</p>
        <Link to="/circles" className="big end">
          {words.circles.title}
        </Link>
      </Page>
    )
  }
  return (
    <Page title={copy.title} back="/me">
      <p lang={langs.closeAccount.text}>{copy.text}</p>
      <p lang={langs.closeAccount.child}>{copy.child}</p>
      <form
        className="col grow"
        onSubmit={(event) => {
          event.preventDefault()
          close(password)
        }}
      >
        {provesBy === 'password' && (
          <Field
            label={words.signIn.password}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            change={setPassword}
            step="account.password"
          />
        )}
        <p role="alert" data-step="account.trouble">
          {trouble && copy.trouble[trouble]}
        </p>
        <Link to="/me" className="big end">
          {copy.no}
        </Link>
        <button className="plain" type="submit" disabled={isWorking} data-step="account.yes-close">
          {isWorking ? copy.closing : copy.yes}
        </button>
      </form>
    </Page>
  )
}
