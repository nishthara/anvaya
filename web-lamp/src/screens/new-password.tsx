import { useState } from 'react'
import { useNewPassword, useSecret } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Field } from '../parts/fields'
import { NeedHelp } from '../parts/help'
import { Page } from '../parts/page'
import { Link } from '../../../web-grey/src/router'

/** Behind the link from the email. */
export function NewPasswordScreen() {
  const secret = useSecret()
  return <Choose key={secret} secret={secret} />
}

function Choose({ secret }: { secret: string | null }) {
  const [{ words, langs }] = useLanguage()
  const { forgotten, account } = words
  const [state, flow] = useNewPassword(secret)
  const [password, setPassword] = useState('')
  if (state.show === 'chosen') return <Then is="chosen" step="new-password.done" />
  if (state.show === 'link_unusable') return <Then is="unusable" step="new-password.unusable" />
  const { sending, trouble } = state
  const choose = sending ? 'choosing' : 'choose'
  return (
    <Page title={forgotten.title} heading={<span lang={langs.forgotten.title}>{forgotten.title}</span>} quiet>
      <form
        className="stack roomy"
        onSubmit={(event) => {
          event.preventDefault()
          void flow.choose(password)
        }}
      >
        <Field
          label={account.password}
          hint={account.passwordHint}
          type="password"
          autoComplete="new-password"
          required
          value={password}
          change={setPassword}
          step="new-password.words"
        />
        <p lang={langs.forgotten.ends}>{forgotten.ends}</p>
        <p role="alert" lang={trouble ? langs.forgotten.trouble[trouble] : undefined}>
          {trouble && forgotten.trouble[trouble]}
        </p>
        <button
          className="press"
          type="submit"
          disabled={sending}
          lang={langs.forgotten[choose]}
          data-step="new-password.save"
        >
          {forgotten[choose]}
        </button>
      </form>
      <NeedHelp />
    </Page>
  )
}

function Then({ is, step }: { is: 'chosen' | 'unusable'; step: string }) {
  const [{ words, langs }] = useLanguage()
  const { title, text, go } = words.forgotten[is]
  const lang = langs.forgotten[is]
  return (
    <Page title={title} heading={<span lang={lang.title}>{title}</span>} quiet>
      <p lang={lang.text}>{text}</p>
      <Link to="/" className="press" lang={lang.go} data-step={step}>
        {go}
      </Link>
      <NeedHelp />
    </Page>
  )
}
