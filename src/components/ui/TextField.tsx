import { Field, type FieldProps } from './Field'

interface TextFieldProps extends FieldProps {
  value: string
  placeholder?: string
  /** O campo é obrigatório e está faltando. */
  invalid?: boolean
  onChange: (value: string) => void
}

export function TextField({ value, placeholder, invalid, onChange, ...field }: TextFieldProps) {
  return (
    <Field {...field}>
      {(control) => (
        <input
          {...control}
          type="text"
          value={value}
          placeholder={placeholder}
          aria-invalid={invalid || undefined}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  )
}
