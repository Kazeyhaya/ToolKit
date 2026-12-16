import type { CellValues } from '../../core/excel/evaluate'
import type { FormulaCell } from '../../core/excel/toSql'
import fields from '../ui/Fields.module.css'
import styles from './ExcelCards.module.css'

interface CellsCardProps {
  cells: FormulaCell[]
  values: CellValues
  onFill: (name: string, value: string) => void
}

/** Valores de exemplo para as células que a fórmula usa. */
export function CellsCard({ cells, values, onFill }: CellsCardProps) {
  return (
    <section className={styles.card} aria-label="Células da fórmula">
      <header className={styles.header}>
        <h2>Células da fórmula</h2>
        <p>Preencha com o que está na planilha para ver o SQL final. Em branco, a célula aparece entre chaves.</p>
      </header>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Célula</th>
            <th scope="col">Valor de exemplo</th>
            <th scope="col">Como a fórmula usa</th>
          </tr>
        </thead>
        <tbody>
          {cells.map(({ name, usage }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td className={styles.sample}>
                <input
                  className={fields.control}
                  type="text"
                  aria-label={`Valor de ${name}`}
                  value={values[name] ?? ''}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(event) => onFill(name, event.target.value)}
                />
              </td>
              <td className={styles.code}>{usage}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
