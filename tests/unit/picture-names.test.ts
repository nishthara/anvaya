import { expect, it } from 'vitest'
import { pictureName } from '../support/picture-name'

/** GitHub refuses to keep a file with a quotation mark, a colon and some others in its name, and all beside it too. */
it.each([
  ['circle 03 Arjun finds it on "Look after this circle"', 'circle-03-Arjun-finds-it-on-Look-after-this-circle.png'],
  ['a: b? <c> | *d*\r\ne', 'a-b-c-d-e.png'],
  ['../up/there.now', 'up-there-now.png'],
  ['my-child 01 Kamala doesn’t, or does', 'my-child-01-Kamala-doesn-t-or-does.png'],
])('a picture of %j has only letters, digits and hyphens in its name', (told, name) => {
  expect(pictureName(told)).toBe(name)
})
