import type { Circle } from '@anvaya/shared'
import { useEffect } from 'react'
import { useKept, useStartCircle } from '../../../web/src/flows'
import { useWords } from '../copy'
import { Link } from '../router'
import { Field } from './fields'

interface Props {
  done: (circle: Circle) => void
  /** Where their circles are in sight already, and the form can go. Without it, a link leads there. */
  close?: () => void
}

/** On a home without a circle, and on the page of all circles for another one. */
export function StartCircle({ done, close }: Props) {
  const copy = useWords()
  const [state, flow] = useStartCircle()
  const [name, setName] = useKept('circle.name', '')
  const started = state.show === 'started' ? state.circle : null
  useEffect(() => {
    if (!started) return
    setName('')
    done(started)
    // Once, when it is there. What `done` is made of may change with every look at the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started])
  const trouble = state.show === 'form' ? state.trouble : null
  const isBusy = state.show === 'started' || state.sending
  return (
    <form
      className="col roomy"
      onSubmit={(event) => {
        event.preventDefault()
        void flow.start(name)
      }}
    >
      <h2>{copy.start.title}</h2>
      <p className="soft">{copy.start.text}</p>
      <Field
        label={copy.start.name}
        placeholder={copy.start.placeholder}
        autoComplete="off"
        required
        value={name}
        change={setName}
        step="circle.name"
      />
      <p role="alert">{trouble && copy.start.trouble[trouble]}</p>
      {trouble === 'already_sent' &&
        (close ? (
          <button type="button" className="big quiet" onClick={close} data-step="circle.see-circles">
            {copy.start.seeCircles}
          </button>
        ) : (
          <Link to="/circles" className="big" data-step="circle.see-circles">
            {copy.start.seeCircles}
          </Link>
        ))}
      <button className="big" type="submit" disabled={isBusy} data-step="circle.start">
        {isBusy ? copy.start.going : copy.start.go}
      </button>
      {close && trouble !== 'already_sent' && (
        <button type="button" className="plain" onClick={close} disabled={isBusy} data-step="circle.not-now">
          {copy.children.not}
        </button>
      )}
    </form>
  )
}
