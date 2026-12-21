import { useId } from 'react'
import { Icon, type IconName } from './Icon'
import styles from './SegmentedControl.module.css'

interface SegmentOption<T extends string> {
  value: T
  label: string
  /** Com ícone, o rótulo fica disponível só para leitores de tela e na dica. */
  icon?: IconName
}

interface SegmentedControlProps<T extends string> {
  label: string
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
}

/** Escolha única entre poucas opções, sempre visíveis. */
export function SegmentedControl<T extends string>({ label, options, value, onChange }: SegmentedControlProps<T>) {
  const name = useId()
  return (
    <div className={styles.group} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value} className={styles.option} title={option.icon && option.label}>
          <input
            type="radio"
            name={name}
            aria-label={option.label}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span data-text={!option.icon || undefined}>{option.icon ? <Icon name={option.icon} /> : option.label}</span>
        </label>
      ))}
    </div>
  )
}
