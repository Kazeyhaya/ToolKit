import { useMemo, type ReactNode } from 'react'
import {
  calculateTaxes,
  compareYears,
  DEFAULT_TAX_INPUT,
  EXAMPLE_TAX_INPUT,
  formatMoney,
  formatRate,
  IBS_CBS_RATES,
  PIS_RATES,
  type PisRegime,
  type TaxInput,
  type TaxYear,
} from '../../core/taxes/calculate'
import type { ItemEdits } from '../../core/nfe/recalculate'
import { ToolTabs } from '../layout/ToolTabs'
import type { SummaryState } from '../summary/ResultSummary'
import { ResultSummary } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { CheckField } from '../ui/CheckField'
import { CopyValue } from '../ui/CopyValue'
import { EmptyState } from '../ui/EmptyState'
import { Panel } from '../ui/Panel'
import { SegmentedControl } from '../ui/SegmentedControl'
import { SelectField } from '../ui/SelectField'
import { TextField } from '../ui/TextField'
import { RecalculateInvoice } from './RecalculateInvoice'
import styles from './TaxTool.module.css'

const YEAR_OPTIONS: { value: TaxYear; label: string }[] = [
  { value: '2026', label: '2026' },
  { value: '2027', label: '2027' },
]

const REGIME_OPTIONS: { value: PisRegime; label: string }[] = [
  { value: 'nonCumulative', label: 'Não cumulativo (lucro real)' },
  { value: 'cumulative', label: 'Cumulativo (lucro presumido)' },
  { value: 'other', label: 'Outra alíquota' },
]

export type TaxTab = 'item' | 'invoice'

/** Aba aberta e mudanças da nota. Só na memória: são dados fiscais. */
export interface RecalcState {
  tab: TaxTab
  edits: ItemEdits
  invoice: number
}

const TABS: { value: TaxTab; label: string }[] = [
  { value: 'item', label: 'Um item' },
  { value: 'invoice', label: 'Recalcular a nota' },
]

const PANEL_ID = 'calcular-impostos'

interface TaxToolProps {
  state: TaxInput
  onChange: (changes: Partial<TaxInput>) => void
  recalc: RecalcState
  onRecalcChange: (changes: Partial<RecalcState>) => void
  /** O mesmo XML de "Validar XML". */
  xml: string
  onXmlChange: (xml: string) => void
  onOpenXmlTool: () => void
  summary: SummaryState
}

/** Ferramenta "Calcular impostos": um item avulso, ou a nota do XML recalculada depois de uma mudança. */
export function TaxTool({ state, onChange, recalc, onRecalcChange, xml, onXmlChange, onOpenXmlTool, summary }: TaxToolProps) {
  return (
    <>
      <ToolTabs label="Cálculos" options={TABS} value={recalc.tab} panelId={PANEL_ID} onChange={(tab) => onRecalcChange({ tab })} />
      <div id={PANEL_ID} className={styles.content} role="tabpanel" aria-label={TABS.find(({ value }) => value === recalc.tab)?.label}>
        {recalc.tab === 'item' ? (
          <ItemTaxes state={state} onChange={onChange} summary={summary} />
        ) : (
          <RecalculateInvoice
            xml={xml}
            onXmlChange={onXmlChange}
            onOpenXmlTool={onOpenXmlTool}
            edits={recalc.edits}
            invoice={recalc.invoice}
            onChange={onRecalcChange}
            summary={summary}
          />
        )}
      </div>
    </>
  )
}

interface ItemTaxesProps {
  state: TaxInput
  onChange: (changes: Partial<TaxInput>) => void
  summary: SummaryState
}

/** Um item avulso: os valores campo a campo, para conferir o XML. */
function ItemTaxes({ state, onChange, summary }: ItemTaxesProps) {
  const result = useMemo(() => calculateTaxes(state), [state])
  const comparison = useMemo(() => (result.isEmpty ? [] : compareYears(state)), [result.isEmpty, state])
  const is2027 = state.year === '2027'
  const rates = IBS_CBS_RATES[state.year]
  const isFilled = (Object.keys(DEFAULT_TAX_INPUT) as (keyof TaxInput)[]).some((key) => state[key] !== DEFAULT_TAX_INPUT[key])

  /** Campo de número; o rótulo traz o nome do campo no XML. */
  const number = (key: keyof TaxInput, label: string, placeholder = '0,00') => (
    <TextField label={label} placeholder={placeholder} value={String(state[key])} onChange={(value) => onChange({ [key]: value })} />
  )

  return (
    <>
      <div className={styles.panels}>
        <Panel
          title="Item da nota"
          actions={
            isFilled ? (
              <Button compact icon="trash" onClick={() => onChange(DEFAULT_TAX_INPUT)}>
                Limpar
              </Button>
            ) : (
              <Button variant="outline" onClick={() => onChange(EXAMPLE_TAX_INPUT)}>
                Usar exemplo
              </Button>
            )
          }
        >
          <div className={styles.form}>
            <Section
              title="Ano da emissão"
              note="Troca as alíquotas do IBS e da CBS. Em 2027, o PIS e a COFINS acabam e o IPI fica zerado."
            >
              <div className={styles.wide}>
                <SegmentedControl
                  label="Ano da emissão"
                  options={YEAR_OPTIONS}
                  value={state.year}
                  onChange={(year) => onChange({ year, ...IBS_CBS_RATES[year] })}
                />
              </div>
            </Section>
            <Section title="Valores" note="Como estão no item do XML. Percentuais sem o %.">
              {number('vProd', 'Produtos (vProd)')}
              {number('vFrete', 'Frete (vFrete)')}
              {number('vSeg', 'Seguro (vSeg)')}
              {number('vOutro', 'Outras (vOutro)')}
              {number('vDesc', 'Desconto (vDesc)')}
              {number('pIPI', 'IPI % (pIPI)', '0')}
              {is2027 && (
                <div className={styles.wide}>
                  <CheckField
                    label="IPI continua (Zona Franca de Manaus)"
                    checked={state.ipiKept}
                    onChange={(ipiKept) => onChange({ ipiKept })}
                  />
                </div>
              )}
            </Section>
            <Section title="ICMS">
              {number('pICMS', 'Alíquota % (pICMS)', '18')}
              {number('pRedBC', 'Redução da base % (pRedBC)', '0')}
              {number('pFCP', 'FCP % (pFCP)', '0')}
              <div className={styles.wide}>
                <CheckField
                  label="IPI na base do ICMS (consumidor final, ou uso e consumo)"
                  checked={state.ipiInIcms}
                  onChange={(ipiInIcms) => onChange({ ipiInIcms })}
                />
              </div>
            </Section>
            <Section
              title="Substituição tributária"
              check={<CheckField label="Tem ST" checked={state.hasSt} onChange={(hasSt) => onChange({ hasSt })} />}
            >
              {state.hasSt && (
                <>
                  {number('pMVAST', 'MVA % (pMVAST)', '0')}
                  {number('pICMSST', 'Alíquota interna do destino % (pICMSST)', '18')}
                  {number('pRedBCST', 'Redução da base % (pRedBCST)', '0')}
                  {number('pFCPST', 'FCP da ST % (pFCPST)', '0')}
                  <div className={styles.wide}>
                    <CheckField
                      label="Interestadual: ajustar a MVA"
                      checked={state.adjustMva}
                      onChange={(adjustMva) => onChange({ adjustMva })}
                    />
                  </div>
                </>
              )}
            </Section>
            {!is2027 && (
              <Section title="PIS e COFINS">
                <SelectField
                  label="Regime"
                  value={state.pisRegime}
                  options={REGIME_OPTIONS}
                  onChange={(pisRegime) => onChange({ pisRegime, ...(pisRegime === 'other' ? {} : PIS_RATES[pisRegime]) })}
                />
                {state.pisRegime === 'other' && (
                  <>
                    {number('pPIS', 'PIS % (pPIS)', '0')}
                    {number('pCOFINS', 'COFINS % (pCOFINS)', '0')}
                  </>
                )}
                <div className={styles.wide}>
                  <CheckField
                    label="Tirar o ICMS da base (Tema 69 do STF)"
                    checked={state.pisWithoutIcms}
                    onChange={(pisWithoutIcms) => onChange({ pisWithoutIcms })}
                  />
                </div>
              </Section>
            )}
            <Section
              title="IBS e CBS"
              check={<CheckField label="Calcular" checked={state.hasIbsCbs} onChange={(hasIbsCbs) => onChange({ hasIbsCbs })} />}
              note={is2027 ? 'Alíquotas de 2027: IBS de 0,05% + 0,05% e CBS de 10,4%.' : 'Alíquotas de teste de 2026.'}
            >
              {state.hasIbsCbs && (
                <>
                  {number('pIBSUF', 'IBS estadual % (pIBSUF)', rates.pIBSUF)}
                  {number('pIBSMun', 'IBS municipal % (pIBSMun)', rates.pIBSMun)}
                  {number('pCBS', 'CBS % (pCBS)', rates.pCBS)}
                </>
              )}
            </Section>
          </div>
        </Panel>
        <Panel title="Valores calculados" description="Cada valor já arredondado, na ordem em que um entra no outro.">
          {result.isEmpty ? (
            <EmptyState icon="calculator" title="Os valores aparecem aqui">
              Comece pelo valor dos produtos.
            </EmptyState>
          ) : (
            <div className={styles.results}>
              <table className={styles.table}>
                <caption>
                  2026 × 2027 <span className={styles.note}>o mesmo item nos dois anos</span>
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Imposto</th>
                    <th scope="col">2026</th>
                    <th scope="col">2027</th>
                    <th scope="col">Diferença</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map(({ label, values }) => {
                    const difference = Math.round((values['2027'] - values['2026']) * 100) / 100
                    return (
                      <tr key={label}>
                        <th scope="row">
                          <span className={styles.compareLabel}>{label}</span>
                        </th>
                        <td className={styles.value} data-current={state.year === '2026' || undefined}>
                          {formatMoney(values['2026'])}
                        </td>
                        <td className={styles.value} data-current={is2027 || undefined}>
                          {formatMoney(values['2027'])}
                        </td>
                        <td className={styles.difference} data-sign={Math.sign(difference)}>
                          {difference > 0 ? '+' : ''}
                          {formatMoney(difference)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {result.groups.map((group) => (
                <table key={group.title} className={styles.table}>
                  <caption>
                    {group.title} <span className={styles.tag}>{group.tag}</span>
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Campo</th>
                      <th scope="col">Valor</th>
                      <th scope="col">Conta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.lines.map((line) => {
                      const shown = line.isRate ? formatRate(line.value) : formatMoney(line.value)
                      return (
                        <tr key={line.field} data-rate={line.isRate || undefined}>
                          <th scope="row">
                            <code>{line.field}</code>
                            <span>{line.label}</span>
                          </th>
                          <td className={styles.value}>
                            {shown}
                            {line.isRate ? '%' : <CopyValue label={`${line.field} ${shown}`} value={line.value.toFixed(2)} />}
                          </td>
                          <td className={styles.formula}>{line.formula}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              ))}
            </div>
          )}
        </Panel>
      </div>
      <ResultSummary {...summary} sources={[{ issues: result.issues, onSelectLine: () => {} }]} />
    </>
  )
}

function Section({ title, note, check, children }: { title: string; note?: string; check?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <div className={styles.heading}>
        <h3>{title}</h3>
        {check}
        {note && <p>{note}</p>}
      </div>
      <div className={styles.fields}>{children}</div>
    </section>
  )
}
