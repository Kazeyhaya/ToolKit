import type { KeyboardEvent, Ref } from 'react'
import { Field, type FieldProps } from './Field'

interface TextFieldProps extends FieldProps {
  value: string
  placeholder?: string
  /** O campo é obrigatório e está faltando. */
  invalid?: boolean
  onChange: (value: string) => void
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  /** Id de um <datalist> com sugestões. */
  list?: string
  ref?: Ref<HTMLInputElement>
}

export function TextField({ value, placeholder, invalid, onChange, onKeyDown, list, ref, ...field }: TextFieldProps) {
  return (
    <Field {...field}>
      {(control) => (
        <input
          {...control}
          ref={ref}
          type="text"
          value={value}
          placeholder={placeholder}
          list={list}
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
