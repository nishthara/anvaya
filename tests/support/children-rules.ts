export type Parent = 'meera' | 'arjun'
export type Where = 'circle' | 'cousins'
export const PARENTS = ['meera', 'arjun'] as const
export const PLACES = ['circle', 'cousins'] as const
interface Made {
  id: string
  by: Parent
  isForChild: boolean
  in: Set<Where>
}

/** SPEC 17 and 30.8 to 30.13, as simple as they can be said. */
export class Rules {
  parents = new Set<Parent>(['meera'])
  yes = new Set<string>()
  /** Whoever became a parent while an admin had closed the circle, and hasn't answered for it yet. */
  unsaid = new Set<string>()
  posts: Made[] = []
  inside = new Set(['meera circle', 'meera cousins', 'arjun circle', 'arjun cousins'])

  isAllowed = (where: Where) =>
    this.parents.size > 0 && [...this.parents].every((one) => this.yes.has(`${one} ${where}`))
  isHere = (where: Where) =>
    this.isAllowed(where) && [...this.parents].some((one) => this.inside.has(`${one} ${where}`))
  isPending = (where: Where) => PARENTS.some((one) => this.unsaid.has(`${one} ${where}`))
  /** Whatever ends its being allowed anywhere takes all that was made for the child from there. */
  change(what: () => void): void {
    const isKept = (where: Where) => this.isAllowed(where) || this.isPending(where)
    const before = PLACES.filter(isKept)
    what()
    for (const where of PLACES) {
      if (![...this.parents].some((one) => this.inside.has(`${one} ${where}`)))
        PARENTS.forEach((one) => (this.unsaid.delete(`${one} ${where}`), this.yes.delete(`${one} ${where}`)))
      if (before.includes(where) && !isKept(where))
        this.posts.filter((post) => post.isForChild).forEach((post) => post.in.delete(where))
    }
  }
  /** One no is enough, also where somebody else has yet to answer. */
  saysNo(one: Parent, where: Where): void {
    this.yes.delete(`${one} ${where}`)
    PARENTS.forEach((each) => this.unsaid.delete(`${each} ${where}`))
  }
  saysYes(one: Parent, where: Where): void {
    this.yes.add(`${one} ${where}`)
    this.unsaid.delete(`${one} ${where}`)
  }
  stepsBack(one: Parent): void {
    for (const post of this.posts) if (post.by === one) post.isForChild = false
    this.parents.delete(one)
    for (const where of PLACES) {
      this.yes.delete(`${one} ${where}`)
      this.unsaid.delete(`${one} ${where}`)
    }
  }
}
