import type { KeyboardEvent, Ref } from 'react'
import { Field, type FieldProps } from './Field'

interface TextFieldProps extends FieldProps {
  value: string
  placeholder?: string
  /** O campo é obrigatório e está faltando. */
  invalid?: boolean
  onChange: (value: string) => void
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  ref?: Ref<HTMLInputElement>
}

export function TextField({ value, placeholder, invalid, onChange, onKeyDown, ref, ...field }: TextFieldProps) {
  return (
    <Field {...field}>
      {(control) => (
        <input
          {...control}
          ref={ref}
          type="text"
          value={value}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
      )}
    </Field>
  )
}
