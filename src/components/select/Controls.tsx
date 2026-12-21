import { useContext, useEffect, useRef } from 'react'
import { Button } from '../ui/Button'
import fields from '../ui/Fields.module.css'
import type { SelectOption } from '../ui/SelectField'
import styles from './SelectBuilder.module.css'
import { ColumnSuggestions } from './suggestions'

/** Controles das linhas de "Gerar SQL": sem rótulo à vista, com o nome para leitores de tela. */

interface CellInputProps {
  label: string
  value: string
  placeholder: string
  className?: string
  /** Começa com o foco, quando a linha acabou de ser criada. */
  focused?: boolean
  disabled?: boolean
  onChange: (value: string) => void
  /** Vários nomes colados de uma vez. Devolve true quando a linha cuidou deles. */
  onPasteText?: (text: string) => boolean
  onEnter?: () => void
  /** Sugere as colunas do banco. */
  isColumn?: boolean
}

export function CellInput({
  label,
  value,
  placeholder,
  className = '',
  focused,
  disabled,
  onChange,
  onPasteText,
  onEnter,
  isColumn,
}: CellInputProps) {
  const ref = useRef<HTMLInputElement>(null)
  const columnList = useContext(ColumnSuggestions)
  useEffect(() => {
    if (focused) ref.current?.focus()
  }, [focused])

  return (
    <input
      ref={ref}
      type="text"
      className={`${fields.control} ${className}`}
      aria-label={label}
      value={value}
      placeholder={placeholder}
      list={isColumn ? columnList : undefined}
      disabled={disabled}
      spellCheck={false}
      autoComplete="off"
      onChange={(event) => onChange(event.target.value)}
      onPaste={(event) => {
        if (onPasteText?.(event.clipboardData.getData('text'))) event.preventDefault()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || !onEnter) return
        event.preventDefault()
        onEnter()
      }}
    />
  )
}

interface CellSelectProps<T extends string> {
  label: string
  value: T
  options: SelectOption<T>[]
  className?: string
  disabled?: boolean
  title?: string
  onChange: (value: T) => void
}

export function CellSelect<T extends string>({
  label,
  value,
  options,
  className = '',
  onChange,
  ...props
}: CellSelectProps<T>) {
  return (
    <select
      {...props}
      className={`${fields.control} ${className}`}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

interface TrimButtonProps {
  label: string
  pressed: boolean
  disabled?: boolean
  onChange: (pressed: boolean) => void
}

export function TrimButton({ label, pressed, disabled, onChange }: TrimButtonProps) {
  return (
    <Button
      variant="outline"
      className={styles.trim}
      aria-pressed={pressed && !disabled}
      aria-label={label}
      title={disabled ? 'TRIM só vale para textos' : 'Tira os espaços das pontas'}
      disabled={disabled}
      onClick={() => onChange(!pressed)}
    >
      TRIM
    </Button>
  )
}
