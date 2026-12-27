import type { ChildStory } from '@anvaya/shared'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ACTIONS, OBJECTS, PEOPLE, PLACES } from '../../shared/src/puppets'
import { Puppets } from '../../web-lamp/src/parts/puppets'
import { drawingOf } from '../../web-lamp/src/puppets/cast'

type Scene = ChildStory['scenes'][number]

const EMPTY: Scene = {
  ...{ fromWord: 0, toWord: 1, quote: 'Paati laughed.', place: null, people: [], objects: [] },
  ...{ action: 'talk', imagined: false, missingWord: null },
}
const drawn = (scene: Partial<Scene>) => renderToStaticMarkup(createElement(Puppets, { scene: { ...EMPTY, ...scene } }))
const isWhole = (svg: string) => !/NaN|undefined|Infinity/u.test(svg)
const countOf = (svg: string, name: string) => svg.split(`class="${name}"`).length - 1

it.each([
  ['person', PEOPLE.map((one) => drawn({ people: [one] }))],
  ['place', PLACES.map((one) => drawn({ place: one }))],
  ['thing', OBJECTS.map((one) => drawn({ objects: [one] }))],
])('every %s that a story can name has a drawing of its own', (_what, all) => {
  // More than the empty stage, and no two the same.
  expect(new Set([drawn({}), ...all]).size).toBe(all.length + 1)
  for (const svg of all) expect(svg.length).toBeGreaterThan(drawn({}).length + 60)
  expect(all.every(isWhole)).toBe(true)
})

it('each person is the figure that they are on every other page', () => {
  for (const who of PEOPLE)
    expect(drawn({ people: [who] })).toContain(
      renderToStaticMarkup(createElement('g', { className: 'body' }, drawingOf(who).drawn)),
    )
})

it('nobody and nothing is there that the scene doesn’t name', () => {
  const svg = drawn({ place: 'home', people: ['child', 'grandmother'], objects: ['murukku', 'rain'] })
  expect([countOf(svg, 'puppet'), countOf(svg, 'thing'), countOf(svg, 'place')]).toEqual([2, 2, 1])
  expect([countOf(drawn({}), 'puppet'), countOf(drawn({}), 'thing'), countOf(drawn({}), 'place')]).toEqual([0, 0, 0])
})

it('as many as one scene can have stand beside each other, inside the picture', () => {
  const svg = drawn({ people: ['father', 'mother', 'child'], objects: ['cow', 'bicycle', 'tree'] })
  const xs = [...svg.matchAll(/<g transform="translate\(([\d.-]+) 204\)/gu)].map(([, x]) => Number(x))
  expect(xs).toHaveLength(6)
  expect(xs).toEqual(xs.toSorted((a, b) => a - b))
  expect(Math.min(...xs)).toBeGreaterThan(20)
  expect(Math.max(...xs)).toBeLessThan(300)
})

it('says the words of the teller to whoever can’t see it, and moves as grey does', () => {
  for (const action of ACTIONS)
    expect(drawn({ action })).toMatch(
      new RegExp(`role="img" aria-label="Paati laughed." class="show ${action} " data-step="show.scene"`, 'u'),
    )
  expect(drawn({ imagined: true })).toContain('class="show talk imagined"')
})
