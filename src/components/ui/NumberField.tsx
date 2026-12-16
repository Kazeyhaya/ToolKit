import { useState } from 'react'
import { Field, type FieldProps } from './Field'

interface NumberFieldProps extends FieldProps {
  value: number
  min?: number
  max: number
  disabled?: boolean
  onChange: (value: number) => void
}

/** Número inteiro sempre dentro dos limites, mesmo enquanto o campo está vazio. */
export function NumberField({ value, min = 0, max, disabled, onChange, ...field }: NumberFieldProps) {
  // O texto digitado fica à parte para permitir apagar o campo antes de redigitar.
  const [draft, setDraft] = useState<string | null>(null)

  const handleChange = (text: string) => {
    setDraft(text)
    const number = Number.parseInt(text, 10)
    onChange(Number.isNaN(number) ? min : Math.min(max, Math.max(min, number)))
  }

  return (
    <Field {...field}>
      {(control) => (
        <input
          {...control}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          disabled={disabled}
          value={draft ?? value}
          onChange={(event) => handleChange(event.target.value)}
          onBlur={() => setDraft(null)}
        />
      )}
    </Field>
  )
}
