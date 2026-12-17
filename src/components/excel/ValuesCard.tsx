import type { MappedValue, Treatment, ValueChoice } from '../../core/excel/toFormula'
import fields from '../ui/Fields.module.css'
import styles from './ExcelCards.module.css'

const TREATMENTS: { value: Treatment; label: string }[] = [
  { value: 'text', label: 'Texto' },
  { value: 'code', label: 'Completar com zeros' },
  { value: 'zeros', label: 'Adicionar zeros' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Data' },
]

/** Mostra a diferença entre completar e adicionar. Com 8 dígitos, o exemplo é um NCM. */
const zeroSample = (treatment: Treatment, digits: number) =>
  treatment === 'code' && digits === 8 ? '2013000' : '987'

interface ValuesCardProps {
  values: MappedValue[]
  onChoose: (id: string, changes: ValueChoice) => void
}

/** Liga cada valor do SQL a uma coluna ou célula da planilha. */
export function ValuesCard({ values, onChoose }: ValuesCardProps) {
  return (
    <section className={styles.card} aria-label="Valores da planilha">
      <header className={styles.header}>
        <h2>Valores da planilha</h2>
        <p>
          Escreva a coluna (C) ou a célula exata (C4) de onde vem cada valor. Só com a coluna, vale a linha dos
          parâmetros. Em branco, o valor fica fixo.
        </p>
      </header>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Campo</th>
            <th scope="col">No SQL</th>
            <th scope="col">Coluna ou célula</th>
            <th scope="col">Tratar como</th>
          </tr>
        </thead>
        <tbody>
          {values.map(({ value, column, cell, treatment, digits, zeros, hasInvalidColumn }, index) => {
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
                      aria-label={`Coluna ou célula de ${name}`}
                      aria-invalid={hasInvalidColumn || undefined}
                      value={column}
                      placeholder="fixo"
                      maxLength={12}
                      spellCheck={false}
                      autoComplete="off"
                      onFocus={(event) => event.target.select()}
                      onChange={(event) => onChoose(value.id, { column: event.target.value })}
                    />
                    {cell && cell !== column && <span className={styles.cell}>{cell}</span>}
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
                        <Amount
                          value={digits}
                          unit="dígitos"
                          sample={zeroSample(treatment, digits)}
                          result={zeroSample(treatment, digits).padStart(digits, '0')}
                          onChange={(amount) => onChoose(value.id, { digits: amount })}
                        />
                      )}
                      {treatment === 'zeros' && (
                        <Amount
                          value={zeros}
                          unit="zeros"
                          sample={zeroSample(treatment, zeros)}
                          result={'0'.repeat(zeros) + zeroSample(treatment, zeros)}
                          onChange={(amount) => onChoose(value.id, { zeros: amount })}
                        />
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

interface AmountProps {
  value: number
  unit: string
  /** Código de exemplo, antes e depois. */
  sample: string
  result: string
  onChange: (amount: number) => void
}

/** Quantidade de dígitos ou de zeros, com um exemplo ao lado. */
function Amount({ value, unit, sample, result, onChange }: AmountProps) {
  return (
    <>
      <label>
        <input
          className={fields.control}
          type="number"
          min={1}
          max={60}
          value={value}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onChange(Math.min(60, Math.max(1, event.target.valueAsNumber || 1)))}
        />
        {unit}
      </label>
      <span className={styles.fixed}>
        {sample} vira {result}
      </span>
    </>
  )
}
