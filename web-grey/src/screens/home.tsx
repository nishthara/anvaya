import type { Circle } from '@anvaya/shared'
import { nameIn, useHome, useSomebodyNew } from '../../../web/src/flows'
import type { Home, WhatsNew } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { onDay } from '../dates'
import { Ball } from '../parts/ball'
import { Face, initialOf, Picture } from '../parts/face'
import { CameLater } from '../parts/came-later'
import { NotNow, Page } from '../parts/page'
import { SomebodyNew } from '../parts/somebody-new'
import { ParentRequestsOf, useRequests } from '../parts/parent-requests'
import { ToTalking } from '../parts/to-talking'
import { StartCircle } from '../parts/start-circle'
import { useWhose, WhoseQuestions } from '../parts/whose-question'
import { onRing, placeOn } from '../ring'
import { Link } from '../router'
import { newLine } from '../whats-new'
import type { NewLine } from '../whats-new'

export function HomeScreen() {
  const copy = useWords()
  const [state, flow] = useHome()
  const newPeople = useSomebodyNew()
  const whose = useWhose()
  const requests = useRequests()
  // Whoever was signed out is asked about them only now.
  const again = () => void Promise.all([flow, newPeople[1], whose.asked[1], requests.asked[1]].map((one) => one.open()))
  if (state.show !== 'ready') return <NotNow show={state.show} again={again} />
  // Or it would push everything down under a finger, and an answer can't be changed.
  if (whose.isLoading || requests.isLoading) return <NotNow show="loading" again={again} />
  const { me, circles } = state.data

  return (
    <Page title={copy.home.hello({ name: me.name })} corner={<ToMe me={me} />} bar>
      <OpenedAgain at={me.openedAgainAt} />
      {circles.length === 0 && <StartCircle done={() => void flow.open()} />}
      <ParentRequestsOf requests={requests} came="first" />
      <SomebodyNew people={newPeople} first={state.data.newPeople} most={3} />
      <WhoseQuestions whose={whose} came="first" />
      <New {...state.data} />
      {circles.length > 0 && <Ring {...state.data} />}
      <Envelopes envelopes={state.data.envelopes} circles={circles} />
      {state.data.sentOnTheWay > 0 && <ToLetters />}
      <ToTalking />
      <CameLater whose={whose} requests={requests} />
    </Page>
  )
}

/** One large thing first, and the next few below it. */
function New({ me, circles, whatsNew }: Home) {
  const copy = useWords()
  const looking = { me: me.id, members: circles.flatMap(({ members }) => members) }
  const first = whatsNew.first && newLine(whatsNew.first, looking, copy, true)
  return (
    <>
      {first && <First {...first} />}
      {!first && circles.length > 0 && <NothingNew circles={circles} whatsNew={whatsNew} />}
      <AlsoNew lines={whatsNew.others.map((one) => ({ ...newLine(one, looking, copy), key: one.key }))} />
      {whatsNew.isMore && <MoreNew />}
    </>
  )
}

function AlsoNew({ lines }: { lines: (NewLine & { key: string })[] }) {
  const copy = useWords()
  if (lines.length === 0) return null
  return (
    <section className="col">
      <h2>{copy.home.alsoNew}</h2>
      <ul className="lines">
        {lines.map(({ key, to, step, title, where }) => (
          <li key={key}>
            <Link to={to} className="row" data-step={step}>
              <span className="grow">
                <b>{title}</b>
                <br />
                <span className="small soft">{where}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function MoreNew() {
  const copy = useWords()
  return (
    <Link to="/me/timeline" className="plain" data-step="home.more">
      {copy.home.more}
    </Link>
  )
}

/** Somebody else may have been in their account, and may have added a way in. */
function OpenedAgain({ at }: { at: string | undefined }) {
  const [{ words: copy, langs }] = useLanguage()
  if (at === undefined) return null
  const { title, text, look } = copy.openedAgain
  return (
    <Link to="/me/ways-in" className="card outlined" lang={langs.openedAgain.title} data-step="home.ways-in">
      <b>{title}</b>
      <span>{text}</span>
      <span className="soft">{look}</span>
    </Link>
  )
}

/** Only while there is one, or it would lead to an empty page. */
function ToLetters() {
  const copy = useWords()
  return (
    <Link to="/letters" className="plain" data-step="letters.open">
      {copy.letters.open}
    </Link>
  )
}

function ToMe({ me: { name, pictureId } }: Pick<Home, 'me'>) {
  const copy = useWords()
  return (
    <Link to="/me" aria-label={copy.me.open} data-step="me.open">
      <Face name={name} picture={pictureId} />
    </Link>
  )
}

/** Only who it is from, and when. What is in it stays a surprise. */
function Envelopes({ envelopes, circles }: Pick<Home, 'envelopes' | 'circles'>) {
  const copy = useWords()
  if (envelopes.length === 0) return null
  const members = circles.flatMap((circle) => circle.members)
  return (
    <section className="col">
      <h2>{copy.envelopes.title}</h2>
      <ul className="col">
        {envelopes.map(({ id, from, landsOn, forChild }) => (
          <li key={id} className="card outlined" data-step="home.envelope">
            <b>{copy.envelopes.from({ name: nameIn(members, from) ?? copy.somebody })}</b>
            <span className="small soft">
              {copy.envelopes.lands({ day: onDay(landsOn) })}
              {forChild && ` · ${copy.forChild({ name: forChild.name })}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function First({ to, step, title, where, open }: NewLine) {
  return (
    <Link to={to} className="card strong" data-step={step}>
      <span className="small">{where}</span>
      <h2>{title}</h2>
      <span>{open}</span>
    </Link>
  )
}

function NothingNew({ circles, whatsNew }: { circles: Circle[]; whatsNew: WhatsNew }) {
  const copy = useWords()
  const [alone] = circles.every(({ members }) => members.length === 1) ? circles : []
  if (alone) {
    return (
      <div className="card">
        <p>{copy.start.onlyYou({ circle: alone.name })}</p>
        <Link to={`/circles/${alone.id}/invite`} className="big" data-step="invite.open">
          {copy.invite.open}
        </Link>
      </div>
    )
  }
  return (
    <div>
      {whatsNew.isNothing && <p>{copy.home.nothingNew}</p>}
      <p className="soft">{copy.home.askIdea}</p>
    </div>
  )
}

function Ring({ me, circles }: Home) {
  const copy = useWords()
  const { shown, more } = onRing(circles)
  const total = shown.length + (more > 0 ? 1 : 0)
  return (
    <nav className="orbit" aria-label={copy.circles.title}>
      <span className="planet" style={{ left: '50%', top: '47%' }}>
        <span className="ball you" aria-hidden="true">
          {initialOf(me.name)}
          {me.pictureId && <Picture key={me.pictureId} id={me.pictureId} />}
        </span>
        <span className="name">{copy.home.you}</span>
      </span>
      {shown.map((circle, n) => (
        <Link
          key={circle.id}
          to={`/circles/${circle.id}`}
          className="planet"
          style={placeOn(n, total)}
          data-step="circle.open"
        >
          <Ball circle={circle} me={me.id} hasNews={circle.hasNew} />
          <span className="name">{circle.name}</span>
        </Link>
      ))}
      {more > 0 && (
        <Link to="/circles" className="planet" style={placeOn(total - 1, total)}>
          <span className="ball" aria-hidden="true">
            +{more}
          </span>
          <span className="name">{copy.home.all({ count: circles.length })}</span>
        </Link>
      )}
    </nav>
  )
}
