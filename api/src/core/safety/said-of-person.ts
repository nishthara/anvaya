import type { PersonId, SafetyCategory } from '@anvaya/shared'
import { isToldAtOnce } from '@anvaya/shared'
import { decidedByAdmin, isAskedAgain, seriousnessOf } from '../../access/decided'
import { partsIn, pictureIn, REPORTED_BY } from '../../access/prints'
import type { Prints } from '../../access/prints'
import type { DatabasePort } from '../../integrations/ports'

/** One report. `by` is null once they have closed their account, and what they said counts all the same. */
export interface SaidOnce {
  by: PersonId | null
  category: SafetyCategory
  /** The fingerprint of the name, or of the picture beside it. */
  of: string
  /** An admin has answered that, or let it through before. */
  isAnswered: boolean
  /** No admin has said yes since then to this, nor to what stood beside it while only this one person spoke of this. */
  isAnew: boolean
  /** An admin has answered that it is about a child: theirs, or what they had said before. */
  isHeard: boolean
}
/** All that was ever said and answered about a name and the picture beside it, as they are now. */
export interface AllSaid {
  prints: Prints
  /** Also of what others see while something newer waits, or the other way round. */
  said: SaidOnce[]
  /** An admin's no holds for one of the two. */
  isClosed: boolean
  isPictureLet: boolean
  /** Of these an admin is asked already, or has to be asked once more when somebody says that it is intimate. */
  asked: string[]
  /** One of the two was closed when an admin said yes to the other, and its own case still waits. */
  isKept: boolean
}
export interface OfPerson {
  /** Why nobody may read the name or see the picture. Closing one closes both. */
  closes: 'admin' | 'two' | 'waits' | null
  /** What the admins hear, once for the name and once for the picture. */
  tells: { part: string; about: SafetyCategory }[]
  /** Who says that something the admins hear of is about a child. Then a copy is kept for the police. */
  ofAChild: (PersonId | null)[]
  /** The same, once two close it. Then the file closes wherever it is. */
  suspect: (PersonId | null)[]
}

/**
 * The one place that says what follows from it. One person alone never closes a name or a picture, whatever they said
 * before and whatever is added later. A threat in a name reaches the admins at once, and so does that a picture is
 * about a child. Of anything else about a picture, and that a name is about a child, they hear once two have ever
 * spoken, whichever of them says so, and when. Whatever is about a child is kept from then on. Two close both. An
 * admin's yes opens only what it is about: the other of the two stays closed while its own case waits, or two people
 * wait for an answer about it. What only one of them said of it has its answer with that yes.
 */
export function whatFollows({ prints, said, isClosed, isPictureLet, asked, isKept }: AllSaid): OfPerson {
  const picture = pictureIn(prints)
  const haveTwoSpoken = peopleIn(said, picture) > 1
  const here = said.filter(({ of }) => partsIn(prints).includes(of))
  const isOpen = (one: SaidOnce) =>
    one.of === picture && one.category === 'child_sexual' ? !one.isHeard : !one.isAnswered
  const isHeardOf = (one: SaidOnce) =>
    isOpen(one) &&
    (haveTwoSpoken ||
      (one.of === picture && one.category === 'child_sexual') ||
      (one.of !== picture && (isToldAtOnce(one.category) || (one.category === 'intimate' && asked.includes(one.of)))))
  const heard = here.filter((one) => seriousnessOf(one.category) > 0 && isHeardOf(one))
  const ofAChild = heard.filter(({ category }) => category === 'child_sexual')

  const isPictureOfAChild = !isPictureLet && ofAChild.some(({ of }) => of === picture)
  const counts = here.filter((one) => one.isAnew && (!one.isAnswered || isPictureOfAChild))
  const areTwo = peopleIn(counts, picture) > 1
  const tells = partsIn(prints).flatMap((part) => {
    const [most] = heard
      .filter(({ of }) => of === part)
      .toSorted((one, other) => seriousnessOf(other.category) - seriousnessOf(one.category))
    return most ? [{ part, about: most.category }] : []
  })
  return {
    closes: isClosed ? 'admin' : isKept ? 'waits' : areTwo ? 'two' : null,
    tells,
    ofAChild: whoIn(ofAChild),
    suspect: areTwo ? whoIn(ofAChild.filter((one) => counts.includes(one))) : [],
  }
}

const whoIn = (said: SaidOnce[]) => [...new Set(said.map(({ by }) => by))]

/** Whoever speaks of both is one. Of those who have gone nobody knows that, so they are as few as they can be. */
function peopleIn(said: SaidOnce[], picture: string): number {
  const gone = said.filter(({ by }) => by === null)
  const ofPicture = gone.filter(({ of }) => of === picture).length
  const here = new Set(said.flatMap(({ by }) => (by === null ? [] : [by])))
  return here.size + Math.max(ofPicture, gone.length - ofPicture)
}

/** The person must be held. */
export async function whatIsSaidOfPerson(tx: DatabasePort, id: string, prints: Prints): Promise<OfPerson> {
  const picture = pictureIn(prints)
  const said = await tx.query<SaidOnce>(
    `select ${REPORTED_BY} as by, category, report.content as of, answered as "isAnswered",
            not before_yes as "isAnew",
            heard or exists (select 1 from admin_case where thing_id = $1 and content = report.content
                                and decision <> 'waiting' and ${REPORTED_BY} = any(said_child)) as "isHeard"
       from report join safety_check looked on looked.id = report.check_id
      where looked.person_id = $1
        and report.content = any($2::text[] || string_to_array(concat_ws(' ', looked.shown_content, looked.content), ' '))`,
    [id, partsIn(prints)],
  )
  const asked = await tx.query<{ content: string }>(
    `select content from admin_case where thing_id = $1 and ((decision = 'waiting' and why = 'disputed') or ${isAskedAgain})`,
    [id],
  )
  const kept = await tx.query(
    `select 1 from admin_case where thing_id = $1 and stays_closed and decision = 'waiting' and content = any($2::text[])`,
    [id, partsIn(prints)],
  )
  return whatFollows({
    ...{ prints, said },
    isClosed: (await decidedByAdmin(tx, id, prints)) === 'closed',
    isPictureLet: picture !== '' && (await decidedByAdmin(tx, id, prints, picture)) === 'open',
    asked: asked.map(({ content }) => content),
    isKept: kept.length > 0,
  })
}
