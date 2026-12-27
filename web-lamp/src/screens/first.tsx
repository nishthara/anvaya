import { useRef } from 'react'
import { useLanguage } from '../../../web-grey/src/copy'
import { Page } from '../../../web-grey/src/parts/page'
import { SignInForm } from '../../../web-grey/src/parts/sign-in-form'
import { Link } from '../../../web-grey/src/router'
import { Lit } from '../parts/lit'
import { OnStage } from '../puppets/puppet'

/** What a stranger finds at our address. The teaser ends at this moon, and somebody has picked up. */
export function FirstScreen({ done }: { done: () => void }) {
  const [{ words: copy, langs }] = useLanguage()
  const signIn = useRef<HTMLHeadingElement>(null)
  return (
    <Page title={copy.first.title} heading={<span lang={langs.first.title}>{copy.first.title}</span>} className="first">
      <Lit label={copy.first.picture}>
        <OnStage figure={{ head: 'curls', body: 'bag' }} x={110} y={299} size={0.92} />
        <OnStage figure="grandmother" x={262} y={302} size={0.92} isTurned />
      </Lit>
      <div className="col in-the-night">
        <p>{copy.signIn.text}</p>
        <Link to="/sign-up" className="big" data-step="sign-up.open">
          {copy.start.title}
        </Link>
        <button
          className="big quiet"
          onClick={() => {
            signIn.current?.scrollIntoView()
            signIn.current?.focus({ preventScroll: true })
          }}
        >
          {copy.signIn.go}
        </button>
      </div>
      <p className="quote" lang={langs.first.what}>
        {copy.first.what}
      </p>
      <ol className="steps">
        {copy.sent.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <section className="col roomy" aria-labelledby="sign-in">
        <h2 ref={signIn} id="sign-in" tabIndex={-1}>
          {copy.signIn.title}
        </h2>
        <SignInForm
          done={done}
          below={
            <Link to="/come-back" className="plain" data-step="come-back.open">
              {copy.comeBack.open}
            </Link>
          }
        />
      </section>
    </Page>
  )
}
