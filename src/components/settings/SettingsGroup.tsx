import { useContext, type ReactNode } from 'react'
import { Icon } from '../ui/Icon'
import { GroupStateContext } from './groupState'
import styles from './SettingsGroup.module.css'

interface SettingsGroupProps<T extends object> {
  title: string
  /** Explicação curta no fim do grupo. */
  note?: string
  defaultOpen?: boolean
  values: T
  defaults: T
  /** Parâmetros que pertencem ao grupo: são eles que "Restaurar" devolve ao padrão. */
  fields: (keyof T)[]
  onChange: (changes: Partial<T>) => void
  children: ReactNode
}

/** Grupo de parâmetros que abre, fecha e volta ao padrão sozinho. */
export function SettingsGroup<T extends object>({
  title,
  note,
  defaultOpen = true,
  values,
  defaults,
  fields,
  onChange,
  children,
}: SettingsGroupProps<T>) {
  const { isOpen, setOpen } = useContext(GroupStateContext)
  const open = isOpen(title) ?? defaultOpen
  const isModified = fields.some((field) => values[field] !== defaults[field])

  const restore = () =>
    onChange(Object.fromEntries(fields.map((field) => [field, defaults[field]])) as Partial<T>)

  return (
    <div className={styles.group}>
      <details
        open={open}
        onToggle={(event) => {
          // O evento também dispara ao montar a tela; só interessa a mudança feita pelo usuário.
          if (event.currentTarget.open !== open) setOpen(title, event.currentTarget.open)
        }}
      >
        <summary className={styles.title}>
          <Icon name="chevron" size={18} />
          {title}
        </summary>
        <div className={styles.fields}>
          {children}
          {note && <p className={styles.note}>{note}</p>}
        </div>
      </details>
      {isModified && (
        <button
          type="button"
          className={styles.restore}
          aria-label={`Restaurar padrão de ${title}`}
          title="Restaurar o padrão desta seção"
          onClick={restore}
        >
          Restaurar
        </button>
      )}
    </div>
  )
}
