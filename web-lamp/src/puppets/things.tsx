import type { ChildStory } from '@anvaya/shared'
import type { ReactNode } from 'react'
import { cut, Holes, Line } from './head'

type Thing = ChildStory['scenes'][number]['objects'][number]

/** What is small in life is held up on a stick, as large as a child sees it. */
const STICK = <path d="M0-84V0" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />

const SPIRAL =
  'M0-122C5-126 9-120 6-115C2-108-9-110-11-119C-13-131-2-138 8-135C20-131 23-118 18-108C11-95-8-93-19-102C-32-113-29-134-16-144C0-155 24-150 32-134'

const murukku = (
  <>
    {STICK}
    <path d={SPIRAL} fill="none" stroke="currentColor" strokeWidth="14" strokeLinecap="round" />
    <path className="crisp" d={SPIRAL} fill="none" strokeWidth="9" strokeLinecap="round" />
    <path d={SPIRAL} fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="butt" strokeDasharray="1.6 6.4" />
  </>
)

const tooth = (
  <>
    {STICK}
    <path
      className="white"
      d="M-26-146Q-14-158 0-150Q14-158 26-146Q36-132 24-112Q20-100 18-88Q15-78 10-86L4-104Q0-110-4-104L-10-86Q-15-78-18-88Q-20-100-24-112Q-36-132-26-146Z"
      stroke="currentColor"
      strokeWidth="5"
      strokeLinejoin="round"
    />
    <path d="M-19-138Q-23-130-18-121" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </>
)

const tree = (
  <>
    <path d="M-16 0Q-8-44-14-84L-40-112L-32-118L-8-98V-130H8V-96L34-122L42-114L14-78Q8-40 20 0Z" />
    <path d="M-72-112Q-96-128-80-150Q-88-178-58-184Q-48-212-18-204Q4-226 28-206Q58-210 64-184Q92-176 82-150Q98-126 72-112Q58-96 38-108Q18-86 0-94Q-20-86-38-108Q-58-96-72-112Z" />
    <Holes d="M-62-146Q-38-186 0-184Q40-188 64-146" apart={15} size={7} />
    <Holes d="M-46-126Q-20-156 6-150Q32-154 50-126" apart={15} size={7} />
    <Line d="M-2-10Q2-40-2-70" />
  </>
)

const lamp = (
  <>
    <path d="M-34 0Q-32-12-10-16L-6-24H6L10-16Q32-12 34 0Z" />
    <path d="M-5-24Q-14-34-5-42Q-12-52-4-60L-5-82H5L4-60Q12-52 5-42Q14-34 5-24Z" />
    <path d="M-44-98Q-22-90 0-92Q22-90 44-98Q34-76 0-76Q-34-76-44-98Z" />
    <path d="M-4-92L0-112L4-92Z" />
    <Holes d="M-26-5H28" />
    <Line d="M-28-88Q0-80 28-88" />
    <path className="flame" d="M-40-102Q-54-116-38-138Q-26-116-40-102ZM40-102Q26-116 38-138Q54-116 40-102Z" />
    <path className="flame" d="M0-114Q-16-130 0-156Q16-130 0-114Z" />
  </>
)

const SPOKES = 'M-22 0H22M0-22V22M-15.5-15.5L15.5 15.5M-15.5 15.5L15.5-15.5'
const wheel = (x: number) => (
  <g transform={`translate(${String(x)} -30)`} fill="none" stroke="currentColor">
    <circle r="27" strokeWidth="6" />
    <path d={SPOKES} strokeWidth="1.600" />
    <circle r="4" fill="currentColor" />
  </g>
)

const bicycle = (
  <>
    {wheel(-48)}
    {wheel(48)}
    <path
      d="M48-30L20-78L-30-74L2-30ZM2-30L20-78M-48-30L-30-74L-35-92Q-38-100-54-98M20-78L18-88"
      fill="none"
      stroke="currentColor"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M4-90Q20-96 36-88Q38-82 28-83L6-84Q0-86 4-90Z" />
    <path d="M42-66H74V-61H42Z" />
    <circle cx="2" cy="-30" r="8" />
    <circle cx="2" cy="-30" r="3" fill={cut} />
  </>
)

const letter = (
  <>
    {STICK}
    <path className="white" d="M-42-148H42V-90H-42Z" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />
    <path
      d="M-42-148L0-114L42-148M-42-90L-12-122M42-90L12-122"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinejoin="round"
    />
    <circle className="seal" cx="0" cy="-114" r="9" />
  </>
)

const cow = (
  <>
    <path d="M-46-60H-32L-34 0H-46ZM-24-58H-12L-16 0H-27ZM38-58H50L54 0H42ZM56-66H70L74 0H62Z" />
    <path d="M-60-104Q-46-112-38-112Q-28-130-14-112Q20-106 62-108Q76-104 75-80Q74-56 62-50Q50-46 40-50Q10-40-20-48Q-42-50-48-66Q-54-78-60-80Z" />
    <path d="M-54-112Q-62-118-74-114Q-92-96-101-82Q-104-72-94-70Q-82-70-72-78L-50-78Z" />
    <path d="M-62-114Q-52-124-44-116Q-50-104-62-106Z" />
    <path
      d="M-72-113Q-86-126-76-142M-64-115Q-66-130-52-138"
      fill="none"
      stroke="currentColor"
      strokeWidth="6"
      strokeLinecap="round"
    />
    <path d="M73-100Q88-90 82-56" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    <path d="M77-58Q84-62 88-56Q90-42 80-34Q74-44 77-58Z" />
    <circle cx="-78" cy="-97" r="3.400" fill={cut} />
    <Holes d="M-55-106Q-46-88-56-72" />
    <Line d="M-20-96Q-12-84-18-66" />
    <Holes d="M8-92Q30-78 54-92" />
    <Holes d="M14-76Q30-66 48-76" />
    <circle className="flame" cx="-54" cy="-64" r="7" stroke="currentColor" strokeWidth="3" />
  </>
)

const tortoise = (
  <>
    <path d="M-34-16H-18L-20 0H-38ZM20-16H36L40 0H22Z" />
    <path d="M-40-24Q-52-20-56-34Q-58-50-72-48Q-86-46-84-34Q-82-26-70-26Q-62-12-42-12Z" />
    <path d="M46-20L62-10L44-10Z" />
    <path d="M-48-14Q-46-62 2-64Q48-62 50-14Q2-6-48-14Z" />
    <Line d="M-42-22Q2-14 44-22" />
    <path d="M-10-54H12L18-38L2-26L-14-38Z" fill="none" stroke={cut} strokeWidth="2.400" strokeLinejoin="round" />
    <Line d="M-14-38L-36-34M18-38L38-34M2-26V-20M-10-54L-14-58M12-54L16-58" />
    <circle cx="-74" cy="-39" r="2.800" fill={cut} />
  </>
)

const hare = (
  <>
    <path d="M-12-78Q-38-104-32-138Q-12-124-2-82ZM-4-80Q-16-110-2-140Q14-118 8-80Z" />
    <path d="M10-74Q14-88-6-88Q-24-88-34-72Q-40-62-30-56Q-20-50-10-52L-20-30L-24-6H-32V0H-12L-6-24L6-10H-4V0H32Q46-8 42-30Q36-52 10-62Z" />
    <circle cx="44" cy="-16" r="9" />
    <Line d="M-22-126Q-20-104-8-86M0-128Q-2-104 2-86" />
    <Line d="M8-12Q8-32 26-32" />
    <circle cx="-20" cy="-71" r="3.200" fill={cut} />
    <Line d="M-34-62L-26-61" width={1.6} />
  </>
)

/** `wide` is the room it needs beside somebody. Whatever has a face looks at the people, who stand on its left. */
const THINGS: Record<Exclude<Thing, 'rain'>, { drawn: ReactNode; wide: number }> = {
  murukku: { drawn: murukku, wide: 88 },
  tooth: { drawn: tooth, wide: 76 },
  tree: { drawn: tree, wide: 170 },
  lamp: { drawn: lamp, wide: 100 },
  bicycle: { drawn: bicycle, wide: 158 },
  letter: { drawn: letter, wide: 98 },
  cow: { drawn: cow, wide: 190 },
  tortoise: { drawn: tortoise, wide: 146 },
  hare: { drawn: hare, wide: 88 },
}

/** Everything but the rain, which falls behind all of them. */
export const thingOf = (thing: Exclude<Thing, 'rain'>) => THINGS[thing]

/** High up, so that no drop hangs on a chin like a tear. */
const DROPS = [40, 78, 114, 146, 184, 218, 254, 290]

export const RAIN = (
  <path
    className="rain"
    d={DROPS.map((x, n) =>
      [10, 46].map((y) => `M${String(x - (y % 5) * 8)} ${String(y + (n % 2) * 15)}l-5 16`).join(''),
    ).join('')}
  />
)
