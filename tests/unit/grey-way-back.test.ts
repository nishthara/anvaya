import { expect, it } from 'vitest'
import { cameFrom, wayBack } from '../../web-grey/src/way-back'

const ID = '0197f0a0-0000-7000-8000-000000000001'

it.each([
  ['/me/timeline', `/posts/${ID}`],
  [`/me/only-mine?at=${ID}`, `/posts/${ID}`],
  [`/me/timeline?at=${ID}`, `/memories/${ID}?in=${ID}`],
  [`/circles/${ID}`, `/children/${ID}`],
  [`/circles/${ID}?at=${ID}`, `/letters/${ID}`],
  [`/circles/${ID}/aloud`, '/me/voice'],
  [`/children/${ID}`, '/me/ways-in'],
  [`/children?circle=${ID}`, `/children/${ID}`],
  ['/letters', `/letters/${ID}`],
])('leads back to %s', (from, to) => {
  expect(wayBack(cameFrom(to, from), '/me')).toBe(from)
})

it('leaves the rest of the address as it is', () => {
  expect(cameFrom(`/posts/${ID}?in=${ID}`, '/letters')).toBe(`/posts/${ID}?in=${ID}&from=%2Fletters`)
})

it.each([
  ...['https://evil.example/', '//evil.example', '/\\evil.example', 'javascript:alert(1)', ' /me/timeline', ''],
  ...['/me/timeline/../../admin', '/me/timeline#x', '/me/close', '/answer', '/come-back', `/circles/${ID}/delete`],
  ...['/circles/1', `/circles/${ID}?at=1&from=//evil.example`, `/me/timeline?at=${ID}&x=1`, `/me/timeline\n`],
])('never leads to %j, which somebody else may have written', (from) => {
  expect(wayBack(`/posts/${ID}?from=${encodeURIComponent(from)}`, '/me')).toBe('/me')
})

it('goes the usual way when nobody says where they come from', () => {
  expect(wayBack('/me/voice', '/me')).toBe('/me')
})
