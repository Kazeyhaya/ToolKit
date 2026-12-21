import { useDeferredValue, useMemo } from 'react'
import { EDIT_FIELDS, recalculateInvoice, type ItemEdit, type ItemEdits } from '../../core/nfe/recalculate'
import { formatMoney } from '../../core/taxes/calculate'
import { EXAMPLE_XML } from '../../core/xml/example'
import { FileButton } from '../editor/FileButton'
import { XML_FILES } from '../nfe/xmlFiles'
import type { SummaryState } from '../summary/ResultSummary'
import { ResultSummary } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { CopyValue } from '../ui/CopyValue'
import { EmptyState } from '../ui/EmptyState'
import { Panel } from '../ui/Panel'
import { SelectField } from '../ui/SelectField'
import styles from './RecalculateInvoice.module.css'

interface RecalculateInvoiceProps {
  /** O mesmo XML de "Validar XML". */
  xml: string
  onXmlChange: (xml: string) => void
  onOpenXmlTool: () => void
  edits: ItemEdits
  invoice: number
  onChange: (changes: { edits?: ItemEdits; invoice?: number }) => void
  summary: SummaryState
}

/** Número do XML como se lê no Brasil, com as mesmas casas: 270.00 vira 270,00. */
const readable = (text: string) => {
  const value = Number(text)
  if (!text || !Number.isFinite(value)) return '0'
  const decimals = Math.min(text.split('.')[1]?.length ?? 0, 10)
  return value.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

/** Aba "Recalcular a nota": muda valores dos itens e mostra o efeito em impostos, totais e pagamento. */
export function RecalculateInvoice({ xml, onXmlChange, onOpenXmlTool, edits, invoice, onChange, summary }: RecalculateInvoiceProps) {
  const deferred = useDeferredValue(edits)
  const result = useMemo(() => recalculateInvoice(xml, deferred, invoice), [xml, deferred, invoice])
  const hasEdits = Object.values(edits).some((edit) => Object.values(edit).some((value) => value?.trim()))
  const setEdit = (item: string, key: keyof ItemEdit, value: string) =>
    onChange({ edits: { ...edits, [item]: { ...edits[item], [key]: value } } })

  if (!result.items.length) {
    const failure = result.issues.find(({ level }) => level === 'error')
    return (
      <Panel title="Recalcular a nota">
        <EmptyState
          icon={failure ? 'error' : 'calculator'}
          tone={failure ? 'error' : 'normal'}
          title={failure ? 'Não dá para recalcular este XML' : 'Os itens aparecem aqui assim que houver um XML'}
          actions={
            <>
              <FileButton variant="outline" accept={XML_FILES} onLoad={onXmlChange} />
              <Button variant="outline" onClick={onOpenXmlTool}>
                {failure ? 'Corrigir em Validar XML' : 'Colar em Validar XML'}
              </Button>
              {!xml.trim() && (
                <Button variant="outline" onClick={() => onXmlChange(EXAMPLE_XML)}>
                  Usar exemplo
                </Button>
              )}
            </>
          }
        >
          {failure?.message ?? 'O XML de “Validar XML” também é usado aqui. Nada sai do seu computador.'}
        </EmptyState>
      </Panel>
    )
  }

  // Grupos de mudanças, na ordem em que aparecem no XML.
  const places = [...new Set(result.changes.map(({ place }) => place))]
  const total = result.total

  return (
    <>
      <div className={styles.panels}>
        <Panel
          title="Itens"
          count={result.items.length}
          description="Escreva só o que muda. Em branco, fica o valor do XML, que aparece de fundo."
          actions={
            hasEdits && (
              <Button compact icon="trash" onClick={() => onChange({ edits: {} })}>
                Desfazer
              </Button>
            )
          }
        >
          {result.invoices.length > 1 && (
            <div className={styles.invoice}>
              <SelectField
                label="Nota do lote"
                value={String(invoice)}
                options={result.invoices.map((label, index) => ({ value: String(index), label }))}
                onChange={(next) => onChange({ invoice: Number(next), edits: {} })}
              />
            </div>
          )}
          <div className={styles.scroll}>
            <table className={styles.items}>
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  {EDIT_FIELDS.map(({ key, label }) => (
                    <th key={key} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.number}>
                    <th scope="row">
                      <span className={styles.number}>{item.number}</span>
                      <span className={styles.name} title={item.name}>
                        {item.name}
                      </span>
                    </th>
                    {EDIT_FIELDS.map(({ key, label }) => {
                      const current = item.values[key]
                      return (
                        <td key={key}>
                          {current === undefined ? (
                            <span className={styles.none} title="O item não tem este campo">
                              —
                            </span>
                          ) : (
                            <input
                              className={styles.input}
                              aria-label={`Item ${item.number}: ${label}`}
                              placeholder={readable(current)}
                              value={edits[item.number]?.[key] ?? ''}
                              inputMode="decimal"
                              autoComplete="off"
                              onChange={(event) => setEdit(item.number, key, event.target.value)}
                            />
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel
          title="O que muda"
          count={result.changes.length || undefined}
          description={
            total && total.after !== total.before
              ? `Total da nota: ${formatMoney(total.before)} → ${formatMoney(total.after)}`
              : 'Impostos, totais e pagamento refeitos com as alíquotas do próprio XML.'
          }
          actions={
            result.xml && (
              <>
                <CopyValue label="o XML recalculado" value={result.xml} />
                <Button
                  variant="primary"
                  icon="fileCheck"
                  onClick={() => {
                    onXmlChange(result.xml)
                    onChange({ edits: {} })
                    onOpenXmlTool()
                  }}
                >
                  Conferir em Validar XML
                </Button>
              </>
            )
          }
        >
          {!result.changes.length ? (
            <EmptyState icon="calculator" title="Mude um valor de um item">
              Por exemplo, o valor unitário do item 1: o ICMS, o PIS, a COFINS, os totais e o pagamento acompanham.
            </EmptyState>
          ) : (
            <div className={styles.scroll}>
              <table className={styles.changes}>
                <thead>
                  <tr>
                    <th scope="col">Campo</th>
                    <th scope="col">Antes</th>
                    <th scope="col">Depois</th>
                  </tr>
                </thead>
                {places.map((place) => (
                  <tbody key={place}>
                    <tr className={styles.place}>
                      <th colSpan={3} scope="rowgroup">
                        {place}
                      </th>
                    </tr>
                    {result.changes
                      .filter((change) => change.place === place)
                      .map((change, index) => (
                        <tr
                          key={`${change.field}:${index}`}
                          data-total={place === 'Totais da nota' && change.field === 'vNF' ? true : undefined}
                        >
                          <th scope="row">
                            <code>{change.field}</code>
                          </th>
                          <td className={styles.before}>{change.before ? readable(change.before) : 'novo'}</td>
                          <td className={styles.after}>{readable(change.after)}</td>
                        </tr>
                      ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </Panel>
      </div>
      <ResultSummary {...summary} sources={[{ issues: result.issues, onSelectLine: () => {} }]} />
    </>
  )
}
