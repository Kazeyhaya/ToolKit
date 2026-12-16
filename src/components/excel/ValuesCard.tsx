import type { MappedValue, Treatment, ValueChoice } from '../../core/excel/toFormula'
import fields from '../ui/Fields.module.css'
import styles from './ExcelCards.module.css'

const TREATMENTS: { value: Treatment; label: string }[] = [
  { value: 'text', label: 'Texto' },
  { value: 'code', label: 'Código com zeros' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Data' },
]

interface ValuesCardProps {
  values: MappedValue[]
  row: number
  onChoose: (id: string, changes: ValueChoice) => void
}

/** Liga cada valor do SQL a uma coluna da planilha. */
export function ValuesCard({ values, row, onChoose }: ValuesCardProps) {
  return (
    <section className={styles.card} aria-label="Valores da planilha">
      <header className={styles.header}>
        <h2>Valores da planilha</h2>
        <p>Escreva a letra da coluna de onde vem cada valor. Em branco, o valor fica fixo na fórmula.</p>
      </header>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Campo</th>
            <th scope="col">No SQL</th>
            <th scope="col">Coluna</th>
            <th scope="col">Tratar como</th>
          </tr>
        </thead>
        <tbody>
          {values.map(({ value, column, treatment, digits, hasInvalidColumn }, index) => {
            const name = value.field || `valor ${index + 1}`
            return (
              <tr key={value.id}>
                <th scope="row">{name}</th>
                <td className={styles.code}>{value.raw}</td>
                <td>
                  <span className={styles.column}>
                    <input
                      className={fields.control}
                      type="text"
                      aria-label={`Coluna de ${name}`}
                      aria-invalid={hasInvalidColumn || undefined}
                      value={column}
                      placeholder="fixo"
                      maxLength={4}
                      spellCheck={false}
                      autoComplete="off"
                      onFocus={(event) => event.target.select()}
                      onChange={(event) => onChoose(value.id, { column: event.target.value })}
                    />
                    {column && !hasInvalidColumn && (
                      <span className={styles.cell}>
                        {column}
                        {value.cell?.row ?? row}
                      </span>
                    )}
                  </span>
                </td>
                <td>
                  {column ? (
                    <span className={styles.treatment}>
                      <select
                        className={fields.control}
                        aria-label={`Tratar ${name} como`}
                        value={treatment}
                        onChange={(event) => onChoose(value.id, { treatment: event.target.value as Treatment })}
                      >
                        {TREATMENTS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      {treatment === 'code' && (
                        <label>
                          <input
                            className={fields.control}
                            type="number"
                            min={1}
                            max={60}
                            value={digits}
                            onFocus={(event) => event.target.select()}
                            onChange={(event) =>
                              onChoose(value.id, { digits: Math.min(60, Math.max(1, event.target.valueAsNumber || 1)) })
                            }
                          />
                          dígitos
                        </label>
                      )}
                    </span>
                  ) : (
                    <span className={styles.fixed}>Igual em todas as linhas</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
