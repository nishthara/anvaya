import type { FamilyPhone } from '../support/family-phone'

export const PASSWORD = 'made-up-for-the-week'
export const emailOf = ({ name }: FamilyPhone) => `${name.toLowerCase()}@example.com`

export async function opensAnAccount(one: FamilyPhone): Promise<void> {
  await one.opensAnvaya()
  await one.seesOneOf('sign-up.open', 'sign-up.name')
  if (!(await one.isThere('sign-up.name'))) await one.taps('sign-up.open')
  await one.types('sign-up.name', one.name)
  await one.types('sign-up.email', emailOf(one))
  await one.types('sign-up.password', PASSWORD)
  await one.taps('sign-up.go')
  await one.sees('circle.name')
}

/** On the page where somebody is invited, without their email. What comes back is the private link to pass on. */
export async function invites(one: FamilyPhone, name: string): Promise<string> {
  await one.types('invite.name', name)
  await one.taps('invite.go')
  return one.reads('invite.link')
}

/** Taps the link. Whoever is new makes an account there. */
export async function comesIn(one: FamilyPhone, link: string): Promise<void> {
  await one.opensLink(link)
  await one.sees('join.go')
  if (await one.isThere('join.email')) await one.types('join.email', emailOf(one))
  if (await one.isThere('join.password')) await one.types('join.password', PASSWORD)
  await one.taps('join.go')
  await one.sees('me.open')
}

export async function startsAnotherCircle(one: FamilyPhone, name: string): Promise<void> {
  await one.goesHome()
  await one.taps('go.circles')
  await one.taps('circles.start-another')
  await one.types('circle.name', name)
  await one.taps('circle.start')
  await one.sees('invite.open')
}

/** Sends it, and says yes to its being checked when that is asked, which is once. */
export async function sends(one: FamilyPhone, part: 'post' | 'side' | 'say-to', done: string): Promise<void> {
  await one.taps(`${part}.send`)
  await one.seesOneOf(`${part}.agree`, done)
  if (await one.isThere(`${part}.agree`)) await one.taps(`${part}.agree`)
  await one.sees(done)
}

/** Long enough that nobody takes it for two quick taps. */
export async function talks(one: FamilyPhone, part: string, forMs = 2500): Promise<void> {
  await one.taps(`${part}.record`)
  await one.sees(`${part}.stop`)
  await new Promise((resolve) => setTimeout(resolve, forMs))
  await one.taps(`${part}.stop`)
  await one.sees(`${part}.play-back`)
}

export async function goesToTheirChild(one: FamilyPhone, child: string): Promise<void> {
  await one.goesHome()
  await one.taps('me.open')
  await one.taps('children.open')
  await one.taps('children.child', child)
  await one.sees('child.place')
}

export async function livesIn(one: FamilyPhone, city: string, country: string): Promise<void> {
  await one.goesHome()
  await one.taps('me.open')
  await one.types('me.city', city)
  await one.picks('me.country', country)
  await one.taps('me.save')
  // Its words come once it is saved, in the language they read. All of them end with this.
  await one.sees('me.saved', '.')
}

/** What is theirs alone, and what they added. The door stands in the middle of home. */
export async function goesToJustMe(one: FamilyPhone): Promise<void> {
  await one.goesHome()
  await one.taps('just-me.open')
  await one.sees('post.open-only-me')
}

/** Everything that reached them, and what they keep for themselves. */
export async function goesToTheirTime(one: FamilyPhone): Promise<void> {
  await one.goesHome()
  await one.taps('me.open')
  await one.taps('timeline.open')
  await one.sees('post.open-only-me')
}
