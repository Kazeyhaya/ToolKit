import {
  addToDate,
  dateDifference,
  formatDate,
  parseDate,
  toIso,
  weekdayOf,
  type DateUnit,
} from '../../core/dates/dates'
import { plural } from '../../core/text'
import type { DatesState } from '../../hooks/useUtilityTools'
import { CopyValue } from '../ui/CopyValue'
import { DateField } from '../ui/DateField'
import { NumberField } from '../ui/NumberField'
import { SelectField, type SelectOption } from '../ui/SelectField'
import styles from './DatesTool.module.css'

const UNIT_OPTIONS: SelectOption<DateUnit>[] = [
  { value: 'days', label: 'dias corridos' },
  { value: 'weekdays', label: 'dias úteis' },
  { value: 'months', label: 'meses' },
]
const OPERATION_OPTIONS: SelectOption<DatesState['operation']>[] = [
  { value: 'add', label: 'Somar' },
  { value: 'subtract', label: 'Subtrair' },
]

const MISSING_DATE = 'Escolha uma data válida.'

interface DatesToolProps {
  state: DatesState
  onChange: (changes: Partial<DatesState>) => void
}

/** Ferramenta "Calcular datas": dias entre duas datas, prazos e vencimentos. */
export function DatesTool({ state, onChange }: DatesToolProps) {
  const from = parseDate(state.from)
  const to = parseDate(state.to)
  const start = parseDate(state.start)
  const difference = from && to && dateDifference(from, to)
  const result = start && addToDate(start, state.operation === 'add' ? state.amount : -state.amount, state.unit)

  return (
    <div className={styles.tool}>
      <section className={styles.card} aria-label="Dias entre duas datas">
        <h2>Dias entre duas datas</h2>
        <div className={styles.fields}>
          <DateField label="Primeira data" value={state.from} onChange={(value) => onChange({ from: value })} />
          <DateField label="Segunda data" value={state.to} onChange={(value) => onChange({ to: value })} />
        </div>
        <div className={styles.results} aria-live="polite">
          {difference ? (
            <>
              <Result label="Dias corridos" value={String(difference.days)} shown={plural(difference.days, 'dia', 'dias')} />
              <Result
                label="Dias úteis"
                value={String(difference.weekdays)}
                shown={plural(difference.weekdays, 'dia', 'dias')}
              />
            </>
          ) : (
            <p className={styles.missing}>{MISSING_DATE}</p>
          )}
        </div>
        <p className={styles.note}>A primeira data não entra na conta.</p>
      </section>

      <section className={styles.card} aria-label="Somar ou subtrair de uma data">
        <h2>Somar ou subtrair de uma data</h2>
        <div className={styles.fields}>
          <DateField label="Data" value={state.start} onChange={(value) => onChange({ start: value })} />
          <SelectField
            label="Operação"
            options={OPERATION_OPTIONS}
            value={state.operation}
            onChange={(operation) => onChange({ operation })}
          />
          <NumberField label="Quantidade" max={10000} value={state.amount} onChange={(amount) => onChange({ amount })} />
          <SelectField label="Unidade" options={UNIT_OPTIONS} value={state.unit} onChange={(unit) => onChange({ unit })} />
        </div>
        <div className={styles.results} aria-live="polite">
          {result ? (
            <>
              <Result label={`Resultado, ${weekdayOf(result)}`} value={formatDate(result)} shown={formatDate(result)} />
              <Result label="Para usar no SQL" value={toIso(result)} shown={toIso(result)} />
            </>
          ) : (
            <p className={styles.missing}>{MISSING_DATE}</p>
          )}
        </div>
        <p className={styles.note}>Se o mês não tiver o dia, vale o último dia dele.</p>
      </section>

      <p className={styles.warning}>Dias úteis são de segunda a sexta. Feriados não são descontados.</p>
    </div>
  )
}

function Result({ label, value, shown }: { label: string; value: string; shown: string }) {
  return (
    <div>
      <p className={styles.label}>{label}</p>
      <p className={styles.value}>
        {shown}
        <CopyValue label={label} value={value} />
      </p>
    </div>
  )
}
