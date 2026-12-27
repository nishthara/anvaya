import type { Member, PersonId } from '@anvaya/shared'
import type { CirclePage } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { WrongTag } from './something-wrong'
import { Sure } from './sure'

interface SomebodysTagProps {
  one: Member
  /** Since they opened the card. */
  isCore: boolean
  runsItNow: boolean
  tagOff: CirclePage['tagOff']
  takeOff: (personId: PersonId) => void
}

/** Something is wrong with what somebody is called here: anybody reports it, and whoever runs the circle takes it off. */
export function SomebodysTag({
  one: { id, name, callName, tag },
  isCore,
  runsItNow,
  tagOff,
  takeOff,
}: SomebodysTagProps) {
  const [{ words: copy, langs }] = useLanguage()
  const words = copy.tag.takeOff
  const did = tagOff?.personId === id ? tagOff.is : null
  return (
    <>
      {tag && <WrongTag tag={tag} />}
      {tag && isCore && (
        <Sure
          open={words.open}
          title={words.title({ name: callName ?? name })}
          text={words.text}
          yes={words.yes}
          no={words.no}
          lang={langs.tag.takeOff.text}
          isWorking={did === 'working'}
          act={() => {
            takeOff(id)
          }}
          steps={{ open: 'tag.take-off', yes: 'tag.yes-take-off' }}
        />
      )}
      <WhatCame did={did} runsItNow={runsItNow} />
    </>
  )
}

type Did = NonNullable<CirclePage['tagOff']>['is']
interface Came<T> {
  done: T
  trouble: Record<Exclude<Did, 'working' | 'done'>, T>
}
/** Of the words, and of their languages. */
const whatCame = <T,>({ done, trouble }: Came<T>, did: Did | null) =>
  did === null || did === 'working' ? undefined : { done, ...trouble }[did]

/** Whoever may not run it any more reads that, and not that something went wrong. */
function WhatCame({ did, runsItNow }: { did: Did | null; runsItNow: boolean }) {
  const [{ words, langs }] = useLanguage()
  if (did === 'not_found' && !runsItNow)
    return (
      <p role="status" lang={langs.newcomer.trouble.not_allowed}>
        {words.newcomer.trouble.not_allowed}
      </p>
    )
  return (
    <p role="status" lang={whatCame(langs.tag.takeOff, did)}>
      {whatCame(words.tag.takeOff, did)}
    </p>
  )
}
