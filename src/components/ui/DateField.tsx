import { Field, type FieldProps } from './Field'

interface DateFieldProps extends FieldProps {
  /** AAAA-MM-DD. Vazio enquanto a data está incompleta. */
  value: string
  onChange: (value: string) => void
}

export function DateField({ value, onChange, ...field }: DateFieldProps) {
  return (
    <Field {...field}>
      {(control) => (
        <input
          {...control}
          type="date"
          min="1900-01-01"
          max="2999-12-31"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  )
}
