import { columnName, type InsertTarget } from '../../core/documents/insertTargets'
import { Button } from '../ui/Button'
import { TextField } from '../ui/TextField'
import styles from './InsertColumns.module.css'

interface InsertColumnsProps {
  /** Nomes padrão das colunas, que também dizem o que cada uma traz. */
  columns: string[]
  names: InsertTarget['columns']
  onChange: (names: InsertTarget['columns']) => void
}

/** Troca os nomes das colunas do INSERT pelos da tabela de quem usa. */
export function InsertColumns({ columns, names, onChange }: InsertColumnsProps) {
  const written = columns.map((column) => columnName(names, column).trim().toLowerCase())
  const isRepeated = (index: number) => written[index] !== '' && written.indexOf(written[index]) !== written.lastIndexOf(written[index])
  const hasRepeated = columns.some((_, index) => isRepeated(index))
  const isChanged = columns.some((column) => columnName(names, column) !== columnName({}, column))

  return (
    <section className={styles.card} aria-label="Colunas do INSERT">
      <header className={styles.header}>
        <h2>Colunas do INSERT</h2>
        <p role={hasRepeated ? 'alert' : undefined} className={hasRepeated ? styles.error : undefined}>
          {hasRepeated
            ? 'Há nomes repetidos: o banco recusa a mesma coluna duas vezes.'
            : 'Escreva o nome de cada coluna na sua tabela. Em branco, ela fica fora do comando.'}
        </p>
        {isChanged && (
          <Button variant="quiet" icon="reset" onClick={() => onChange({})}>
            Restaurar nomes
          </Button>
        )}
      </header>
      <div className={styles.fields}>
        {columns.map((column, index) => (
          <TextField
            key={column}
            label={column}
            value={columnName(names, column)}
            placeholder="fora do comando"
            invalid={isRepeated(index)}
            onChange={(name) => onChange({ ...names, [column]: name })}
          />
        ))}
      </div>
    </section>
  )
}
