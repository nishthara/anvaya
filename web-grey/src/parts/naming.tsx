import type { Member } from '@anvaya/shared'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { CirclePage, useCircle } from '../../../web/src/flows'
import { useLanguage, useWords } from '../copy'
import { Field, LanguageChoice } from './fields'

interface NamingProps {
  one: Member
  named: CirclePage['named']
  flow: Pick<ReturnType<typeof useCircle>[1], 'callThem' | 'correct'>
}

/**
 * What I call somebody. `mayCorrect`: who somebody is that can't say it themselves yet, for whoever runs the circle.
 * `isCore` is whether they do so now. Where that has changed since the card was opened, it says so.
 */
export function NamingThem({ mayCorrect, isCore, ...seen }: NamingProps & { mayCorrect: boolean; isCore: boolean }) {
  return (
    <>
      <CallThem {...seen} />
      {mayCorrect && <Correct {...seen} isCore={isCore} />}
    </>
  )
}

const howIs = (named: CirclePage['named'], { id }: Member, what: 'call' | 'about') =>
  named?.personId === id && named.what === what ? named.is : null

function CallThem({ one, named, flow }: NamingProps) {
  const [{ words: copy, langs }] = useLanguage()
  const [calls, setCalls] = useState(one.callName ?? '')
  const { open, hint } = copy.naming.call
  return (
    <Changing
      open={open({ name: one.name })}
      step="call"
      is={howIs(named, one, 'call')}
      save={() => flow.callThem(one.id, calls)}
    >
      <Field label={copy.newcomer.callName} maxLength={100} value={calls} change={setCalls} step="circle.call-name" />
      <p className="small soft" lang={langs.naming.call.hint}>
        {hint}
      </p>
    </Changing>
  )
}

/** Why the backend won't have it any more, in plain words. */
function useWhyNotNow({ joined }: Member, isCore: boolean): Why | null {
  const [{ words, langs }] = useLanguage()
  if (!isCore) return { text: words.newcomer.trouble.not_allowed, lang: langs.newcomer.trouble.not_allowed }
  return joined ? { text: words.naming.about.hasJoined, lang: langs.naming.about.hasJoined } : null
}

function Correct({ one, named, flow, isCore }: NamingProps & { isCore: boolean }) {
  const [{ words: copy, langs }] = useLanguage()
  const [name, setName] = useState(one.name)
  const [language, setLanguage] = useState(one.language)
  // What stood there when they began, since the page looks again by itself.
  const [was, setWas] = useState({ name, language })
  const { open, hint } = copy.naming.about
  const whyNot = useWhyNotNow(one, isCore)
  return (
    <Changing
      open={open({ name: one.callName ?? one.name })}
      step="about"
      is={howIs(named, one, 'about')}
      whyNot={whyNot}
      save={async () => {
        const about = { ...(name !== was.name && { name }), ...(language !== was.language && { language }) }
        const isSaved = await flow.correct(one.id, about)
        if (isSaved) setWas({ name, language })
        return isSaved
      }}
    >
      <Field
        label={copy.newcomer.name}
        required
        maxLength={100}
        value={name}
        change={setName}
        step="circle.their-name"
      />
      <LanguageChoice
        label={copy.newcomer.language}
        value={language}
        change={setLanguage}
        step="circle.their-language"
      />
      <p className="small soft" lang={langs.naming.about.hint}>
        {hint}
      </p>
    </Changing>
  )
}

interface Why {
  text: string
  lang: string | undefined
}
interface ChangingProps {
  open: string
  step: 'call' | 'about'
  is: NonNullable<CirclePage['named']>['is'] | null
  /** Instead of what went wrong, once it did. */
  whyNot?: Why | null
  save: () => Promise<boolean>
  children: ReactNode
}
/** Nothing did when it isn't theirs to change any more: then only that is said. */
function WhatWentWrong({ is, whyNot }: Pick<ChangingProps, 'is'> & { whyNot: Why | null }) {
  const { is: words } = useWords().naming
  if (is === null || is === 'saved' || is === 'working') return <p role="alert" />
  // No connection, or being signed out, is still what it is.
  const why = is === 'not_found' || is === 'failed' ? whyNot : null
  return (
    <p role="alert" lang={why?.lang}>
      {why?.text ?? words[is]}
    </p>
  )
}

/** Closed until it is wanted, and closed again once it is saved. */
function Changing({ open, step, is, whyNot = null, save, children }: ChangingProps) {
  const [{ words: copy }] = useLanguage()
  const [isOpen, setIsOpen] = useState(false)
  const { naming: words } = copy
  const turn = () => {
    setIsOpen(!isOpen)
  }
  if (!isOpen) {
    return (
      <>
        <button className="plain" onClick={turn} data-step={`circle.${step}`}>
          {open}
        </button>
        <p role="status" data-step={is === 'saved' ? `circle.${step}-saved` : undefined}>
          {is === 'saved' && words.is.saved}
        </p>
      </>
    )
  }
  return (
    <form
      className="col"
      onSubmit={(event) => {
        event.preventDefault()
        void save().then((isSaved) => {
          if (isSaved) setIsOpen(false)
        })
      }}
    >
      {children}
      <WhatWentWrong is={is} whyNot={whyNot} />
      <button className="big" type="submit" disabled={is === 'working'} data-step={`circle.${step}-save`}>
        {is === 'working' ? words.is.working : words.save}
      </button>
      <button className="plain" type="button" onClick={turn}>
        {words.not}
      </button>
    </form>
  )
}
