import type { MappedValue, Treatment, ValueChoice } from '../../core/excel/toFormula'
import { CheckField } from '../ui/CheckField'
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

/** Liga cada valor do SQL a uma coluna, célula ou intervalo da planilha. */
export function ValuesCard({ values, onChoose }: ValuesCardProps) {
  return (
    <section className={styles.card} aria-label="Valores da planilha">
      <header className={styles.header}>
        <h2>Valores da planilha</h2>
        <p>
          Escreva a coluna (C) ou a célula exata (C4) de onde vem cada valor. Só com a coluna, vale a linha dos
          parâmetros. Em branco, o valor fica fixo. Para trazer vários códigos em um IN, escreva o intervalo
          (A1:A100).
        </p>
      </header>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Campo</th>
            <th scope="col">No SQL</th>
            <th scope="col">Coluna, célula ou intervalo</th>
            <th scope="col">Tratar como</th>
          </tr>
        </thead>
        <tbody>
          {values.map((mapped, index) => {
            const { value, column, cell, isReplaced, hasInvalidColumn } = mapped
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
                      aria-label={`Coluna, célula ou intervalo de ${name}`}
                      aria-invalid={hasInvalidColumn || undefined}
                      value={column}
                      placeholder={value.list && !value.list.operator ? 'ex.: A1:A100' : 'fixo'}
                      disabled={isReplaced}
                      maxLength={25}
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
                    <TreatmentFields
                      mapped={mapped}
                      name={name}
                      onChange={(changes) => onChoose(value.id, changes)}
                    />
                  ) : (
                    <span className={styles.fixed}>
                      {isReplaced ? 'Trocado pelo intervalo da lista' : 'Igual em todas as linhas'}
                    </span>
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

interface TreatmentFieldsProps {
  mapped: MappedValue
  name: string
  onChange: (changes: ValueChoice) => void
}

/** Como o valor da planilha entra no SQL. No intervalo, também as aspas e a vírgula. */
function TreatmentFields({ mapped, name, onChange }: TreatmentFieldsProps) {
  const { treatment, digits, zeros, range, quotes, spaced } = mapped
  const sample = zeroSample(treatment, digits)
  return (
    <span className={styles.treatment}>
      <select
        className={fields.control}
        aria-label={`Tratar ${name} como`}
        value={treatment}
        onChange={(event) => onChange({ treatment: event.target.value as Treatment })}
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
          sample={sample}
          result={sample.padStart(digits, '0')}
          onChange={(amount) => onChange({ digits: amount })}
        />
      )}
      {treatment === 'zeros' && (
        <Amount
          value={zeros}
          unit="zeros"
          sample={sample}
          result={'0'.repeat(zeros) + sample}
          onChange={(amount) => onChange({ zeros: amount })}
        />
      )}
      {range && (
        <>
          <CheckField label="Aspas simples" checked={quotes} onChange={(checked) => onChange({ quotes: checked })} />
          <CheckField
            label="Espaço depois da vírgula"
            checked={spaced}
            onChange={(checked) => onChange({ spaced: checked })}
          />
        </>
      )}
    </span>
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
