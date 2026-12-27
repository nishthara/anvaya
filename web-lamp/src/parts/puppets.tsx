import type { ChildStory } from '@anvaya/shared'
import { sceneAt } from '../../../web/src/flows'
import type { PlayerState } from '../../../web/src/flows'
import { OnStage } from '../puppets/puppet'
import { PLACES } from '../puppets/places'
import { RAIN, thingOf } from '../puppets/things'
import { Moon } from './lit'

type Scene = ChildStory['scenes'][number]
type Who = Scene['people'][number]
type Standing = Exclude<Scene['objects'][number], 'rain'>

/** The stage in its own units, and how large somebody is who has it all to themselves. */
const [WIDE, GROUND, LARGEST] = [320, 200, 0.78]
/** The room that somebody needs, with both arms. */
const ROOM = 118

/** Everybody in one row, as large as they fit, the people first. They look to the right, where the things are. */
function inARow(people: Who[], things: Standing[]) {
  const rooms = [...people.map(() => ROOM), ...things.map((thing) => thingOf(thing).wide)]
  const all = rooms.reduce((sum, room) => sum + room, 0)
  const size = Math.min(LARGEST, (WIDE - 12) / Math.max(1, all))
  const middles = rooms.map((room, n) => rooms.slice(0, n).reduce((sum, one) => sum + one, room / 2))
  return { size, xs: middles.map((middle) => WIDE / 2 + (middle - all / 2) * size) }
}

const isStanding = (object: Scene['objects'][number]) => object !== 'rain'

function Thing({ thing }: { thing: Standing }) {
  const { drawn } = thingOf(thing)
  return (
    <g className="thing">
      <g className="edge" transform="translate(-3 -2.500)">
        {drawn}
      </g>
      <g className="body">{drawn}</g>
    </g>
  )
}

/** The show in front of the lamp. It says nothing in letters, and somebody who can't see it gets the words of the teller. */
export function Puppets({ scene }: { scene: Scene }) {
  const { people, objects, place, action, imagined, quote } = scene
  const things = objects.filter(isStanding)
  const { size, xs } = inARow(people, things)
  const at = (n: number) => `translate(${String(xs[n] ?? WIDE / 2)} ${String(GROUND + 4)}) scale(${String(size)})`
  return (
    <svg
      viewBox="0 0 320 220"
      role="img"
      aria-label={quote}
      className={`show ${action} ${imagined ? 'imagined' : ''}`}
      data-step="show.scene"
    >
      <path className="star" d="M12 20h.1M34 62h.1M300 14h.1M286 50h.1M8 104h.1M314 92h.1M58 12h.1M262 24h.1" />
      <Moon x={160} y={172} r={164} />
      {place && <g className="place">{PLACES[place]}</g>}
      {objects.includes('rain') && <g className="thing">{RAIN}</g>}
      <path className="ground" d="M0 198Q160 190 320 198V220H0Z" />
      {people.map((who, n) => (
        <g key={who} transform={at(n)}>
          <g className="puppet">
            <OnStage figure={who} x={-8} />
          </g>
        </g>
      ))}
      {things.map((thing, n) => (
        <g key={thing} transform={at(people.length + n)}>
          <Thing thing={thing} />
        </g>
      ))}
    </svg>
  )
}

/** The scene that goes with what is heard. The first one while nothing plays, and nothing without a show. */
export const ShowOf = ({ story: { scenes }, sound }: { story: ChildStory; sound: PlayerState }) => (
  <StageOf scenes={scenes} sound={sound} />
)

export function StageOf({ scenes, sound }: { scenes: Scene[]; sound: PlayerState | null }) {
  const scene = scenes[sound?.is === 'playing' ? sceneAt(scenes, sound.atMs, sound.ofMs) : 0]
  return scene ? <Puppets key={scene.fromWord} scene={scene} /> : null
}
