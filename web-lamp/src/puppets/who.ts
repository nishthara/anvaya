import type { Member } from '@anvaya/shared'
import type { Figure, Known } from './cast'

/**
 * Only from what somebody calls them, never from a name. A word that means one person here and another there, such as
 * Dada or Nana, isn't in it: a puppet that says too little is better than a wrong one.
 */
const CALLED: [Known, string][] = [
  ['grandfather', 'thatha thaatha thattha tatha ajoba ajja muthachan appuppan grandpa grandfather grandad தாத்தா తాత'],
  ['grandmother', 'paati patti ammamma ammumma ajji aaji dadi naani grandma grandmother granny பாட்டி दादी अम्मम्मा'],
  ['father', 'appa nanna acha achan papa daddy dad father அப்பா पापा నాన్న'],
  ['mother', 'amma aai maa mummy mum mom mother அம்மா माँ मां अम्मा అమ్మ'],
]
const FIGURES = new Map(CALLED.flatMap(([figure, words]) => words.split(' ').map((word) => [word, figure] as const)))

const HEADS = ['curls', 'parted', 'bob', 'cap', 'ringlets', 'topknot', 'short', 'hat', 'headphones', 'plait'] as const
const BODIES = ['bag', 'shawl', 'book', 'jacket', 'cup', 'umbrella'] as const
/** The light behind them, and the light along one side. */
const LIGHTS = ['moonlight', 'lamplight', 'pink-light'] as const
const RIMS = ['ember', 'berry', 'red'] as const

export interface Look {
  figure: Figure
  light: (typeof LIGHTS)[number]
  rim: (typeof RIMS)[number]
}

/** The same number for the same person, and as good as any other for the next one. */
function numberOf(id: string): number {
  let sum = 0x811c9dc5
  for (const letter of id) sum = Math.imul(sum ^ (letter.codePointAt(0) ?? 0), 0x01000193)
  return (sum ^ (sum >>> 15)) >>> 0
}

const knownBy = (callName: string | null) =>
  (callName ?? '')
    .normalize('NFC')
    .toLowerCase()
    .split(/\s+/u)
    .map((word) => FIGURES.get(word))
    .find((figure) => figure !== undefined)

/**
 * How somebody is drawn, the same on every page: by what whoever looks calls them, and else by who it is. Never by their
 * name.
 */
export function lookOf({ id, callName }: Pick<Member, 'id' | 'callName'>): Look {
  let left = numberOf(id)
  const pick = <T>(all: readonly [T, ...T[]]): T => {
    const chosen = all[left % all.length] ?? all[0]
    left = Math.floor(left / all.length)
    return chosen
  }
  const anybody = { head: pick(HEADS), body: pick(BODIES) }
  return { figure: knownBy(callName) ?? anybody, light: pick(LIGHTS), rim: pick(RIMS) }
}
