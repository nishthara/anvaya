import type { Circle } from '@anvaya/shared'
import { nameIn, useHome, useSomebodyNew } from '../../../web/src/flows'
import type { Home, NewThing, WhatsNew } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { onDay } from '../dates'
import type { Gone } from '../as-opened'
import { Ball } from '../parts/ball'
import { Face, initialOf, Picture } from '../parts/face'
import { CameLater } from '../parts/came-later'
import { HasCome } from '../parts/has-come'
import { useAsOpened } from '../parts/keeps-shape'
import { NotNow, Page } from '../parts/page'
import { SomebodyNew } from '../parts/somebody-new'
import { ParentRequestsOf, useRequests } from '../parts/parent-requests'
import type { Requests } from '../parts/parent-requests'
import { ToTalking } from '../parts/to-talking'
import { StartCircle } from '../parts/start-circle'
import { useWhose, WhoseQuestions } from '../parts/whose-question'
import type { Whose } from '../parts/whose-question'
import { onRing, placeOn } from '../ring'
import { Link } from '../router'
import { newLine } from '../whats-new'
import type { NewLine } from '../whats-new'

export function HomeScreen() {
  const [state, flow] = useHome()
  const newPeople = useSomebodyNew()
  const whose = useWhose()
  const requests = useRequests()
  // Whoever was signed out is asked about them only now.
  const again = () => void Promise.all([flow, newPeople[1], whose.asked[1], requests.asked[1]].map((one) => one.open()))
  if (state.show !== 'ready') return <NotNow show={state.show} again={again} />
  // Or it would push everything down under a finger, and an answer can't be changed.
  if (whose.isLoading || requests.isLoading) return <NotNow show="loading" again={again} />
  return <AsOpened now={state.data} flow={flow} newPeople={newPeople} whose={whose} requests={requests} />
}

interface Props {
  now: Home
  flow: ReturnType<typeof useHome>[1]
  newPeople: ReturnType<typeof useSomebodyNew>
  whose: Whose
  requests: Requests
}

/** It keeps its shape until it is opened again, or until they ask for what has come. */
function AsOpened({ now, flow, newPeople, whose, requests }: Props) {
  const copy = useWords()
  const [people] = newPeople
  const cards = people.show === 'ready' ? people.data.cards : now.newPeople
  const { home, people: only, gone, hasCome, showsAll } = useAsOpened({ home: now, people: cards })
  const { me, circles } = home
  const show = () => {
    showsAll()
    window.scrollTo(0, 0)
    // The button goes, and the keyboard with it. What is new begins right below.
    document.querySelector('h1')?.focus({ preventScroll: true })
  }

  return (
    <Page
      title={copy.home.hello({ name: me.name })}
      corner={<ToMe me={now.me} />}
      className="keeps-shape"
      aboveBar={<HasCome isTrue={hasCome} show={show} />}
      bar
    >
      <OpenedAgain at={me.openedAgainAt} />
      {circles.length === 0 && <StartCircle done={() => void flow.open().then(showsAll)} />}
      <ParentRequestsOf requests={requests} came="first" />
      <SomebodyNew people={newPeople} first={now.newPeople} only={only} most={3} />
      <WhoseQuestions whose={whose} came="first" />
      <New {...home} gone={gone} hasCome={hasCome} />
      {circles.length > 0 ? <Ring {...home} gone={gone} /> : <ToJustMe />}
      <Envelopes envelopes={home.envelopes} circles={circles} gone={gone} />
      {home.sentOnTheWay > 0 && <ToLetters />}
      <ToTalking />
      <CameLater whose={whose} requests={requests} />
    </Page>
  )
}

const itsPlace = (isGone: boolean) => (isGone ? ' its-place' : '')

/** One large thing first, and the next few below it. */
function New({ me, circles, whatsNew, gone, hasCome }: Home & { gone: Gone; hasCome: boolean }) {
  const copy = useWords()
  const looking = { me: me.id, members: circles.flatMap(({ members }) => members) }
  const { first } = whatsNew
  const lineOf = (one: NewThing) => ({
    ...newLine(one, looking, copy, one === first),
    key: one.key,
    isGone: gone.thing(one),
  })
  return (
    <>
      {first && <First {...lineOf(first)} />}
      {!first && circles.length > 0 && <NothingNew circles={circles} whatsNew={whatsNew} hasCome={hasCome} />}
      <AlsoNew lines={whatsNew.others.map(lineOf)} />
      {whatsNew.isMore && <MoreNew />}
    </>
  )
}

interface LineProps extends NewLine {
  isGone: boolean
}
function AlsoNew({ lines }: { lines: (LineProps & { key: string })[] }) {
  const copy = useWords()
  if (lines.length === 0) return null
  return (
    <section className="col">
      <h2>{copy.home.alsoNew}</h2>
      <ul className="lines">
        {lines.map(({ key, to, step, title, where, isGone }) => (
          <li key={key}>
            <Link to={to} className={`row${itsPlace(isGone)}`} data-step={isGone ? undefined : step}>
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

/** Where their circles will be, once they are in one. */
function ToJustMe() {
  const [{ words, langs }] = useLanguage()
  return (
    <Link to="/just-me" className="big quiet" lang={langs.justMe.title} data-step="just-me.open">
      {words.justMe.title}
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

function ToMe({ me: { id, name, pictureId } }: Pick<Home, 'me'>) {
  const copy = useWords()
  return (
    <Link to="/me" aria-label={copy.me.open} data-step="me.open">
      <Face who={{ id, callName: null }} name={name} picture={pictureId} />
    </Link>
  )
}

/** Only who it is from, and when. What is in it stays a surprise. */
function Envelopes({ envelopes, circles, gone }: Pick<Home, 'envelopes' | 'circles'> & { gone: Gone }) {
  const copy = useWords()
  if (envelopes.length === 0) return null
  const members = circles.flatMap((circle) => circle.members)
  return (
    <section className="col">
      <h2>{copy.envelopes.title}</h2>
      <ul className="col">
        {envelopes.map(({ id, from, landsOn, forChild }) => (
          <li
            key={id}
            className={`card outlined${itsPlace(gone.other(id))}`}
            data-step={gone.other(id) ? undefined : 'home.envelope'}
          >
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

function First({ to, step, title, where, open, isGone }: LineProps) {
  return (
    <Link to={to} className={`card strong${itsPlace(isGone)}`} data-step={isGone ? undefined : step}>
      <span className="small">{where}</span>
      <h2>{title}</h2>
      <span>{open}</span>
    </Link>
  )
}

interface NothingProps {
  circles: Circle[]
  whatsNew: WhatsNew
  hasCome: boolean
}
function NothingNew({ circles, whatsNew, hasCome }: NothingProps) {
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
      {/* It isn't true any more once something has come. */}
      {whatsNew.isNothing && <p className={itsPlace(hasCome).trim()}>{copy.home.nothingNew}</p>}
      <p className="soft">{copy.home.askIdea}</p>
    </div>
  )
}

function Ring({ me, circles, gone }: Home & { gone: Gone }) {
  const copy = useWords()
  const { shown, more } = onRing(circles)
  const total = shown.length + (more > 0 ? 1 : 0)
  return (
    <nav className="orbit" aria-label={copy.circles.title}>
      <Link
        to="/just-me"
        className="planet"
        style={{ left: '50%', top: '47%' }}
        aria-label={copy.justMe.title}
        data-step="just-me.open"
      >
        <span className="ball you" aria-hidden="true">
          {initialOf(me.name)}
          {me.pictureId && <Picture key={me.pictureId} id={me.pictureId} />}
        </span>
        <span className="name">{copy.justMe.you}</span>
      </Link>
      {shown.map((circle, n) => (
        <Link
          key={circle.id}
          to={`/circles/${circle.id}`}
          className={`planet${itsPlace(gone.other(circle.id))}`}
          style={placeOn(n, total)}
          data-step={gone.other(circle.id) ? undefined : 'circle.open'}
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
