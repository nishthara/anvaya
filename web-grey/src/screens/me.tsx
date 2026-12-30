import { useEffect, useState } from 'react'
import { countriesIn, useMyPicture, useProfile } from '../../../web/src/flows'
import type { ProfileState } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { CheckNote } from '../parts/check-note'
import { Choice, Field, LanguageChoice } from '../parts/fields'
import { MayAi } from '../parts/may-ai'
import { MyPicture } from '../parts/my-picture'
import { NotNow, Page } from '../parts/page'
import { WithAYes } from '../parts/to-talking'
import { goTo, Link } from '../router'

type Flow = ReturnType<typeof useProfile>[1]
type Mine = Extract<ProfileState, { show: 'profile' }>

/** Somebody's own page. */
export function MeScreen() {
  const [{ words: copy, langs }] = useLanguage()
  const [state, flow] = useProfile()
  const hasLeft = state.show === 'left'
  useEffect(() => {
    if (hasLeft) goTo('/', { instead: true })
  }, [hasLeft])
  if (state.show === 'left') return null
  if (state.show !== 'profile') return <NotNow show={state.show} again={() => void flow.open()} />
  const isBusy = state.doing === 'working'
  return (
    <Page title={copy.me.title} back="/" bar>
      <CheckNote
        check={state.me.check}
        about={state.me.pictureId ? 'me_with_picture' : 'me'}
        what={{ kind: 'person', id: state.me.id }}
        again={() => void flow.open()}
      />
      <PictureAndFields state={state} flow={flow} />
      <AboutAi state={state} flow={flow} />
      {state.aiAllowed !== true && <WithAYes />}
      <Link to="/children" className="big quiet" lang={langs.children.open} data-step="children.open">
        {copy.children.open}
      </Link>
      <Link to="/just-me" className="big quiet" lang={langs.justMe.title} data-step="just-me.open">
        {copy.justMe.title}
      </Link>
      <Link to="/me/voice" className="big quiet" data-step="voice.open">
        {copy.lend.open}
      </Link>
      <Link to="/me/ways-in" className="big quiet" data-step="me.ways-in">
        {copy.me.waysIn}
      </Link>
      <Link to="/me/reports" className="plain" lang={langs.reports.title} data-step="reports.open">
        {copy.reports.title}
      </Link>
      <Link to="/me/taken-out" className="plain" lang={langs.takenDown.list.title} data-step="taken.open">
        {copy.takenDown.list.title}
      </Link>
      <Link to="/me/blocked" className="plain" lang={langs.blocking.title} data-step="blocking.open">
        {copy.blocking.title}
      </Link>
      {state.hasUnsent && (
        <p lang={langs.me.unsent} data-step="me.unsent">
          {copy.me.unsent}
        </p>
      )}
      <button className="plain" disabled={isBusy} onClick={() => void flow.signOut()} data-step="me.sign-out">
        {copy.me.signOut}
      </button>
      <Link to="/me/deleted-circles" className="plain" lang={langs.deletedCircles.title} data-step="deleted.open">
        {copy.deletedCircles.title}
      </Link>
      <Link to="/me/close" className="plain" data-step="account.close">
        {copy.closeAccount.open}
      </Link>
    </Page>
  )
}

/** A no after a yes deletes something, so it is asked once more. */
function AboutAi({ state: { aiAllowed, aiAnsweredAt, doing, isLeaving }, flow }: { state: Mine; flow: Flow }) {
  const [{ words: copy, langs }] = useLanguage()
  const [isAsking, setIsAsking] = useState(false)
  if (!isAsking || aiAllowed !== true) {
    return (
      <MayAi
        allowed={aiAllowed}
        choose={(allowed) => {
          if (aiAllowed === true && !allowed) setIsAsking(true)
          // After a lost answer their yes may have been kept, though a no is shown. So every no goes.
          else if (!allowed || allowed !== aiAllowed || doing === 'working') void flow.allowAi(allowed)
        }}
        part="me"
        since={aiAnsweredAt}
        isOff={isLeaving}
      />
    )
  }
  const { title, goes, stays, yes, no } = copy.me.aiSure
  return (
    <div role="group" aria-labelledby="sure-about-ai" className="card" lang={langs.me.aiSure.title}>
      <b id="sure-about-ai">{title}</b>
      <p>{goes}</p>
      <p>{stays}</p>
      <button
        className="big"
        disabled={doing === 'working'}
        onClick={() => {
          void flow.allowAi(false).then(() => {
            setIsAsking(false)
          })
        }}
        data-step="me.ai-yes-no"
      >
        {yes}
      </button>
      <button
        className="plain"
        onClick={() => {
          setIsAsking(false)
        }}
        data-step="me.ai-keep"
      >
        {no}
      </button>
    </div>
  )
}

/** Both change one profile, so neither is saved while the other is on its way. */
function PictureAndFields({ state, flow }: { state: Mine; flow: Flow }) {
  const picture = useMyPicture(flow)
  return (
    <>
      <MyPicture state={state} picture={picture} />
      <Fields state={state} flow={flow} mayNotSave={picture[0].is === 'working'} />
    </>
  )
}

interface FieldsProps {
  state: Mine
  flow: Flow
  mayNotSave: boolean
}

function Fields({ state: { me, doing, trouble }, flow, mayNotSave }: FieldsProps) {
  const [{ words: copy, language: app }] = useLanguage()
  const countries = [
    { value: '', name: copy.me.noCountry },
    ...countriesIn(app).map(({ code, name }) => ({ value: code, name })),
  ]
  const [name, setName] = useState(me.name)
  const [language, setLanguage] = useState(me.language)
  const [cityName, setCityName] = useState(me.city?.name ?? '')
  const [country, setCountry] = useState(me.city?.country ?? '')
  return (
    <form
      className="col roomy"
      onSubmit={(event) => {
        event.preventDefault()
        void flow.save({ name, language, cityName, country })
      }}
    >
      <Field label={copy.me.name} autoComplete="name" required value={name} change={setName} step="me.name" />
      <LanguageChoice label={copy.me.language} value={language} change={setLanguage} step="me.language" />
      <div className="col">
        <Field label={copy.me.city} value={cityName} change={setCityName} maxLength={100} step="me.city" />
        <Choice label={copy.me.country} value={country} options={countries} change={setCountry} step="me.country" />
        <span className="small soft">{copy.me.cityHint}</span>
      </div>
      <p role="alert">{trouble && copy.me.trouble[trouble]}</p>
      <p role="status" data-step="me.saved">
        {doing === 'saved' && copy.me.saved}
      </p>
      <button className="big" type="submit" disabled={mayNotSave || doing === 'working'} data-step="me.save">
        {doing === 'working' ? copy.me.saving : copy.me.save}
      </button>
    </form>
  )
}
