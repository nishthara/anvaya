import type { SafetyCategory } from '@anvaya/shared'

/**
 * The fingerprints of something as it was: of all of it, and before that, for a person, of their name and of their
 * picture if they have one, with a space between them. What somebody reports and an admin decides is about one of them,
 * so it follows the name or the picture. A look is about all of it.
 */
export type Prints = string

export const partsIn = (prints: Prints): string[] => prints.split(' ').filter((one) => one !== '')
export const wholeOf = (prints: Prints): string => partsIn(prints).at(-1) ?? ''

/** What is said to be intimate or about a child is about the picture, if there is one, and all the rest about the name. */
export function partOf(prints: Prints, about: SafetyCategory | null): string {
  const [name = '', picture, whole] = partsIn(prints)
  return whole !== undefined && picture !== undefined && isOfPicture(about) ? picture : name
}
/** Of a person. */
export const nameIn = (prints: Prints): string => partsIn(prints)[0] ?? ''
/** What nobody reads yet, or any more. That is what its author can ask about. */
export function unseenIn(prints: Prints, shown: Prints | null): string[] {
  const seen = partsIn(shown ?? '')
  return partsIn(prints).filter((one) => !seen.includes(one))
}
/** Empty when there is none. */
export function pictureIn(prints: Prints): string {
  const [, picture = '', whole] = partsIn(prints)
  return whole === undefined ? '' : picture
}
export const isPictureIn = (prints: Prints, part: string): boolean => part !== '' && pictureIn(prints) === part
const isOfPicture = (about: SafetyCategory | null) => about === 'intimate' || about === 'child_sexual'

/** As SQL: who said something of a name or a thing, or of the picture of a person. Null once they closed their account. */
export const REPORTED_BY = 'coalesce(report.by_id, report.picture_by)'

const nobody = (which: string) => `count(*) filter (where ${REPORTED_BY} is null and report.content ${which})`
/**
 * As SQL: how many people said something. Whoever closed their account since counts too, and what one of them said of a
 * name and of the picture beside it counts once.
 */
export const peopleWhoSay = (picture: string) =>
  `(count(distinct ${REPORTED_BY}) + greatest(${nobody(`= ${picture}`)}, ${nobody(`<> ${picture}`)}))::int`

/**
 * As SQL: a picture beside a name is closed by two people, so admins hear of it once two have said something of the two,
 * also when they have answered one of them. One person who speaks of both is still one.
 */
export const isSaidByTwo = (thing: string, picture: string) => `(select ${peopleWhoSay(picture)}
  from report join safety_check spoken on spoken.id = report.check_id where spoken.thing_id = ${thing}
   and report.content = any(string_to_array(concat_ws(' ', spoken.shown_content, spoken.content), ' '))) > 1`

/** As SQL: one fingerprint is among those in a column. */
export const isOneOf = (one: string, prints: string) => `${one} = any(string_to_array(${prints}, ' '))`
