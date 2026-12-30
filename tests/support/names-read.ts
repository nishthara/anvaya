/** What others see, and what waits. */
export interface Row {
  id: string
  name: string
  wantedName: string | null
  picture: string | null
  wantedPicture: string | null
  city: string | null
  status: string
  /** Others can open the picture, if there is one. */
  isPictureOpen: boolean
}
export interface Case {
  id: string
  part: string | null
  why: string
  about: string | null
  othersCanSee: boolean
  yesOpensAll: boolean
}
/** What an admin has read of the two. */
export interface Read {
  name: string
  beside: string
}
