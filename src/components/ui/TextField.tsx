import { Field, type FieldProps } from './Field'

interface TextFieldProps extends FieldProps {
  value: string
  placeholder?: string
  onChange: (value: string) => void
}

export function TextField({ value, placeholder, onChange, ...field }: TextFieldProps) {
  return (
    <Field {...field}>
      {(control) => (
        <input
          {...control}
          type="text"
          value={value}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  )
}
