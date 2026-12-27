import type { Language } from '@anvaya/shared'
import type { ComponentProps, ReactNode } from 'react'
import { useLanguage } from '../copy'
import { languagesIn } from '../languages'

interface LabelledProps {
  label: string
  labelLang?: string | undefined
  hint?: string | undefined
  hintLang?: string | undefined
  children: ReactNode
}
function Labelled({ label, labelLang, hint, hintLang, children }: LabelledProps) {
  return (
    <label className="col tight">
      <span className="small soft" lang={labelLang}>
        {label}
      </span>
      {children}
      {hint && (
        <span className="small soft" lang={hintLang}>
          {hint}
        </span>
      )}
    </label>
  )
}

interface FieldProps extends Omit<ComponentProps<'input'>, 'onChange' | 'value' | 'className'> {
  label: string
  /** For words that only a person translates, so that a screen reader says them right. */
  labelLang?: string | undefined
  hint?: string
  hintLang?: string | undefined
  value: string
  change: (value: string) => void
  step?: string
}

export function Field({ label, labelLang, hint, hintLang, change, step, ...rest }: FieldProps) {
  return (
    <Labelled label={label} labelLang={labelLang} hint={hint} hintLang={hintLang}>
      <input
        className="field"
        {...rest}
        onChange={({ target }) => {
          change(target.value)
        }}
        data-step={step}
      />
    </Labelled>
  )
}

interface ChoiceProps<T extends string> {
  label: string
  labelLang?: string | undefined
  value: T
  options: { value: T; name: string }[]
  change: (value: T) => void
  step?: string
}

export function Choice<T extends string>({ label, labelLang, value, options, change, step }: ChoiceProps<T>) {
  return (
    <Labelled label={label} labelLang={labelLang}>
      <select
        className="field"
        value={value}
        onChange={({ target }) => {
          change(target.value as T)
        }}
        data-step={step}
      >
        {options.map(({ value: one, name }) => (
          <option key={one} value={one}>
            {name}
          </option>
        ))}
      </select>
    </Labelled>
  )
}

export function LanguageChoice(props: Omit<ChoiceProps<Language>, 'options'>) {
  const [{ tag }] = useLanguage()
  return <Choice {...props} options={languagesIn(tag)} />
}
