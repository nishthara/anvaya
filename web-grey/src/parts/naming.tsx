import type { Member } from '@anvaya/shared'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { CirclePage, useCircle } from '../../../web/src/flows'
import { useLanguage } from '../copy'
import { Field, LanguageChoice } from './fields'

interface NamingProps {
  one: Member
  named: CirclePage['named']
  flow: Pick<ReturnType<typeof useCircle>[1], 'callThem' | 'correct'>
}

/** What I call somebody, and for whoever runs the circle, who somebody is that can't say it themselves yet. */
export function NamingThem({ isCore, ...seen }: NamingProps & { isCore: boolean }) {
  return (
    <>
      <CallThem {...seen} />
      {isCore && !seen.one.joined && <Correct {...seen} />}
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

function Correct({ one, named, flow }: NamingProps) {
  const [{ words: copy, langs }] = useLanguage()
  const [name, setName] = useState(one.name)
  const [language, setLanguage] = useState(one.language)
  // What stood there when they began, since the page looks again by itself.
  const [was, setWas] = useState({ name, language })
  const { open, hint } = copy.naming.about
  return (
    <Changing
      open={open({ name: one.callName ?? one.name })}
      step="about"
      is={howIs(named, one, 'about')}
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

interface ChangingProps {
  open: string
  step: 'call' | 'about'
  is: NonNullable<CirclePage['named']>['is'] | null
  save: () => Promise<boolean>
  children: ReactNode
}
/** Closed until it is wanted, and closed again once it is saved. */
function Changing({ open, step, is, save, children }: ChangingProps) {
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
      <p role="alert">{is !== null && is !== 'saved' && is !== 'working' && words.is[is]}</p>
      <button className="big" type="submit" disabled={is === 'working'} data-step={`circle.${step}-save`}>
        {is === 'working' ? words.is.working : words.save}
      </button>
      <button className="plain" type="button" onClick={turn}>
        {words.not}
      </button>
    </form>
  )
}
