import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useSignIn } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Field } from './fields'
import { Forgotten } from './forgotten'
import { OnceKnown } from './once-known'

/** `below`: other ways in. The button stays right below the fields, whatever appears after it. */
export function SignInForm({ done, below }: { done: () => void; below?: ReactNode }) {
  const copy = useWords()
  const [state, flow] = useSignIn()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const isIn = state.show === 'signed_in'
  useEffect(() => {
    if (isIn) done()
    // Once, when they are in. What `done` is made of may change with every look at the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isIn])
  if (state.show === 'signed_in') return null
  const { sending, trouble, canPasskey, isKnown } = state

  return (
    <>
      <form
        className="col"
        onSubmit={(event) => {
          event.preventDefault()
          void flow.signIn(email, password)
        }}
      >
        <Field
          label={copy.signIn.email}
          type="email"
          autoComplete="username"
          required
          value={email}
          change={setEmail}
          step="sign-in.email"
        />
        <Field
          label={copy.signIn.password}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          change={setPassword}
          step="sign-in.password"
        />
        <p role="alert">{trouble && copy.signIn.trouble[trouble]}</p>
        <div className="col">
          <button className="big" type="submit" disabled={sending} data-step="sign-in.go">
            {sending ? copy.signIn.going : copy.signIn.go}
          </button>
          {canPasskey && (
            <button
              type="button"
              className="big quiet"
              disabled={sending}
              onClick={() => void flow.withPasskey()}
              data-step="sign-in.with-passkey"
            >
              {copy.signIn.passkey}
            </button>
          )}
        </div>
      </form>
      <OnceKnown is={isKnown}>
        <Forgotten below={below} />
      </OnceKnown>
    </>
  )
}
