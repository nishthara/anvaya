import type { HelperOffer, HelperThing } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Link } from '../router'
import { Icon } from './icons'

type Person = Extract<HelperOffer, { is: 'person' }>

/** Whom or what it understood. Only a tap opens it, because it may have misheard. */
export function Understood({ offer, choose }: { offer: HelperOffer; choose: (personId: Choice['personId']) => void }) {
  switch (offer.is) {
    case 'nothing':
      return null
    case 'person':
      return <ForThem {...offer} />
    case 'choice':
      return <Which choices={offer.choices} choose={choose} />
    case 'things':
      return <Things things={offer.things} />
    case 'ways':
      return <OtherWays />
  }
}

function ForThem({ kind, personId, name, circleId, circleName }: Person) {
  const { talking } = useWords()
  const where = new URLSearchParams({ circle: circleId, person: personId })
  return (
    <section className="card outlined">
      <h2>{talking.person[kind]({ name })}</h2>
      <p className="small soft">{circleName}</p>
      <Link to={`/${kind === 'letter' ? 'post' : 'ask'}?${where.toString()}`} className="big" data-step="talking.go">
        {talking.go[kind]({ name })}
      </Link>
      <p className="small soft">{talking.or}</p>
    </section>
  )
}

type Choice = Extract<HelperOffer, { is: 'choice' }>['choices'][number]

function Which({ choices, choose }: { choices: Choice[]; choose: (personId: Choice['personId']) => void }) {
  const { talking } = useWords()
  return (
    <section className="col">
      <h2>{talking.which}</h2>
      {choices.map(({ personId, name, circleName }) => (
        <button
          key={personId}
          className="big quiet"
          onClick={() => {
            choose(personId)
          }}
          data-step="talking.choose"
        >
          {name}
          <span className="small soft">{circleName}</span>
        </button>
      ))}
    </section>
  )
}

function Things({ things }: { things: HelperThing[] }) {
  const { talking, somebody } = useWords()
  return (
    <section className="col">
      {things.map((thing) => (
        <Link key={addressOf(thing)} to={addressOf(thing)} className="big" data-step="talking.thing">
          {talking.thing[thing.kind]({ name: thing.from ?? somebody })}
        </Link>
      ))}
      <p className="small soft">{talking.or}</p>
    </section>
  )
}

function addressOf(thing: HelperThing): string {
  if (thing.kind === 'letter') return `/letters/${thing.letterId}`
  return `/threads/${thing.threadId}${thing.kind === 'question' ? '/tell' : ''}`
}

/** The ordinary pages. They need no AI, and no listening. */
export function OtherWays() {
  const { talking } = useWords()
  return (
    <section className="col">
      <h2 className="small">{talking.waysTitle}</h2>
      <Link to="/" className="big quiet with-icon" data-step="talking.news">
        <Icon name="home" />
        {talking.ways.news}
      </Link>
      <Link to="/ask" className="big quiet with-icon" data-step="talking.ask">
        <Icon name="microphone" />
        {talking.ways.ask}
      </Link>
      <Link to="/post" className="big quiet with-icon" data-step="talking.write">
        <Icon name="pen" />
        {talking.ways.write}
      </Link>
    </section>
  )
}
