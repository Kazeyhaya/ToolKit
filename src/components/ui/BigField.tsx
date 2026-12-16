import { useId, useRef, type ReactNode } from 'react'
import styles from './BigField.module.css'
import { Button } from './Button'

interface BigFieldProps {
  label: string
  value: string
  placeholder: string
  hint: string
  invalid?: boolean
  /** O que está errado. Aparece no lugar da dica. */
  error?: string
  onChange: (value: string) => void
  onClear: () => void
  /** Recebe o texto colado inteiro, com as quebras de linha. Devolve true quando já tratou dele. */
  onPaste?: (text: string) => boolean
  /** Botão ao lado do campo. */
  children?: ReactNode
}

/** Campo único que é o ponto de partida da tela: já vem com o foco e seleciona tudo ao receber o clique. */
export function BigField({ label, value, placeholder, hint, invalid, error, onChange, onClear, onPaste, children }: BigFieldProps) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.row}>
        <div className={styles.field}>
          <input
            ref={inputRef}
            id={id}
            className={styles.input}
            value={value}
            placeholder={placeholder}
            aria-invalid={invalid || undefined}
            aria-describedby={`${id}-hint`}
            autoComplete="off"
            autoFocus
            spellCheck={false}
            onChange={(event) => onChange(event.target.value)}
            onPaste={(event) => {
              if (onPaste?.(event.clipboardData.getData('text'))) event.preventDefault()
            }}
            onFocus={(event) => event.target.select()}
          />
          {value && (
            <Button
              icon="clear"
              iconOnly
              className={styles.clear}
              onClick={() => {
                onClear()
                inputRef.current?.focus()
              }}
            >
              Limpar
            </Button>
          )}
        </div>
        {children}
      </div>
      <p id={`${id}-hint`} className={styles.hint} data-error={Boolean(error)} aria-live="polite">
        {error ?? hint}
      </p>
    </div>
  )
}
