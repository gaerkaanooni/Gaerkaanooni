'use client'

import type { ReactNode } from 'react'

/**
 * Shared field pieces for the public intake forms: a visible question label, a
 * one-line helper linked with aria-describedby, and an inline error. Errors are
 * also listed in an ErrorSummary at the top of the form.
 */

export type FieldErrors = Record<string, string>

export interface ControlAria {
  'aria-describedby': string
  'aria-invalid': true | undefined
}

export function Field({
  id,
  label,
  helper,
  error,
  children,
}: {
  id: string
  label: string
  helper?: string
  error?: string
  children: (aria: ControlAria) => ReactNode
}) {
  const describedBy = [helper ? `${id}-help` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ')
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {helper && (
        <p className="field-help" id={`${id}-help`}>
          {helper}
        </p>
      )}
      {children({ 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  )
}

/** A checkbox and its label on one row; the whole row is the tap target. */
export function CheckField({
  id,
  label,
  helper,
  checked,
  onChange,
}: {
  id: string
  label: string
  helper?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="field">
      <label className="choice" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby={helper ? `${id}-help` : undefined}
        />
        <span>{label}</span>
      </label>
      {helper && (
        <p className="field-help" id={`${id}-help`}>
          {helper}
        </p>
      )}
    </div>
  )
}

export function RadioGroup<T extends string>({
  name,
  legend,
  helper,
  value,
  options,
  onChange,
}: {
  name: string
  legend: string
  helper?: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="field radio-group" aria-describedby={helper ? `${name}-help` : undefined}>
      <legend className="field-label">{legend}</legend>
      {helper && (
        <p className="field-help" id={`${name}-help`}>
          {helper}
        </p>
      )}
      {options.map((o) => (
        <label className="choice" key={o.value} htmlFor={`${name}-${o.value}`}>
          <input
            id={`${name}-${o.value}`}
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  )
}

/** One alert box at the top of the form: field problems and server errors together. */
export function ErrorSummary({ errors, serverError }: { errors: FieldErrors; serverError?: string }) {
  const messages = Object.values(errors)
  if (messages.length === 0 && !serverError) return null
  return (
    <div className="form-errors" role="alert">
      {messages.length > 0 && <p className="form-errors-title">Please check these before sending:</p>}
      {messages.length > 0 && (
        <ul>
          {Object.entries(errors).map(([id, msg]) => (
            <li key={id}>
              <a href={`#${id}`}>{msg}</a>
            </li>
          ))}
        </ul>
      )}
      {serverError && <p>{serverError}</p>}
    </div>
  )
}

/** Focus the first field that failed validation. */
export function focusFirstError(errors: FieldErrors) {
  const first = Object.keys(errors)[0]
  if (first) document.getElementById(first)?.focus()
}
