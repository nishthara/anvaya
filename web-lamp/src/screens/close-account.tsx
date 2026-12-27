import { useState } from 'react'
import { useCloseAccount } from '../../../web/src/flows'
import type { CloseAccountPage } from '../../../web/src/flows'
import { Link } from '../../../web-grey/src/router'
import { useLanguage, useWords } from '../copy'
import { Field } from '../parts/fields'
import { NotNow, Page } from '../parts/page'

/** Says all that goes, and only then asks for the password or passkey. */
export function CloseAccountScreen() {
  const { closeAccount: copy, sent } = useWords()
  const [state, flow] = useCloseAccount()
  if (state.show === 'closed') {
    return (
      <Page title={copy.closed} quiet>
        <Link to="/" className="press" data-step="account.closed">
          {sent.done}
        </Link>
      </Page>
    )
  }
  if (state.show !== 'ready') return <NotNow show={state.show} again={() => void flow.open()} />
  const { nobodyElseRuns } = state.data
  if (nobodyElseRuns.length > 0) return <NobodyElse circles={nobodyElseRuns} />
  return <Ready page={state.data} close={(password) => void flow.closeAccount(password)} />
}

function NobodyElse({ circles }: { circles: string[] }) {
  const copy = useWords()
  return (
    <Page title={copy.closeAccount.open} back="/me" quiet>
      <p className="large" data-step="account.nobody-else">
        {copy.closeAccount.nobodyElseRuns({ circles: circles.join(', ') })}
      </p>
      <Link to="/circles" className="press">
        {copy.circles.title}
      </Link>
    </Page>
  )
}

function Ready({ page, close }: { page: CloseAccountPage; close: (password: string) => void }) {
  const [{ words, langs }] = useLanguage()
  const [password, setPassword] = useState('')
  const copy = words.closeAccount
  const { provesBy, isWorking, trouble } = page
  return (
    <Page title={copy.title} back="/me" quiet>
      <div className="stack">
        <p lang={langs.closeAccount.text}>{copy.text}</p>
        <p lang={langs.closeAccount.child}>{copy.child}</p>
      </div>
      <form
        className="stack roomy"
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
        <div className="stack act">
          <Link to="/me" className="press">
            {copy.no}
          </Link>
          <button className="word" type="submit" disabled={isWorking} data-step="account.yes-close">
            {isWorking ? copy.closing : copy.yes}
          </button>
        </div>
      </form>
    </Page>
  )
}
