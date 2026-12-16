import { useId, useState } from 'react'
import { analyzeKey, groupKey, KEY_STATUS_LABELS } from '../../core/nfe/accessKey'
import type { KeyComparison, XmlKey } from '../../core/nfe/xmlKey'
import { plural } from '../../core/text'
import type { SummaryState } from '../summary/ResultSummary'
import { Button } from '../ui/Button'
import { CopyValue } from '../ui/CopyValue'
import { Icon } from '../ui/Icon'
import styles from './XmlKeyArea.module.css'

interface XmlKeyAreaProps extends SummaryState {
  keys: XmlKey[]
  /** Recebe a posição da chave na lista. */
  onAnalyze: (index: number) => void
  onOpenDanfe: (invoice: number) => void
}

/** Chave de acesso achada no XML, comparada com os dados da nota. */
export function XmlKeyArea({ keys, isOpen, onToggle, onAnalyze, onOpenDanfe }: XmlKeyAreaProps) {
  const tableId = useId()
  const [selected, setSelected] = useState(0)
  // O XML pode ter sido trocado por outro com menos notas.
  const index = Math.min(selected, keys.length - 1)
  const { key, invoice, comparisons } = keys[index]
  const analysis = key ? analyzeKey(key) : null
  const isValid = analysis?.status === 'valid'

  return (
    <section className={styles.area} aria-label="Chave de acesso">
      <div className={styles.bar}>
        <h2 className={styles.title}>
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={tableId}
            disabled={!comparisons.length}
            title={isOpen ? 'Recolher a comparação' : 'Comparar a chave com a nota'}
            onClick={() => onToggle(!isOpen)}
          >
            <Icon name="chevron" size={18} />
            Chave de acesso
          </button>
        </h2>
        {keys.length > 1 && (
          <select
            className={styles.select}
            aria-label="Nota"
            value={index}
            onChange={(event) => setSelected(Number(event.target.value))}
          >
            {keys.map(({ label, key: option }, position) => (
              <option key={position} value={position}>
                {label === 'Chave citada no XML' ? option : label}
              </option>
            ))}
          </select>
        )}
        {key ? (
          <span className={styles.key}>
            {groupKey(key)} <CopyValue label="chave de acesso" value={key} />
          </span>
        ) : (
          <span>O XML não traz a chave.</span>
        )}
        {analysis && (
          <span className={styles.check} data-level={isValid ? 'success' : 'error'} title={analysis.reason}>
            <Icon name={isValid ? 'success' : 'error'} />
            {KEY_STATUS_LABELS[analysis.status]}
          </span>
        )}
        {key && comparisons.length > 0 && <Totals comparisons={comparisons} />}
        <div className={styles.actions}>
          {key && (
            <Button variant="outline" onClick={() => onAnalyze(index)}>
              Analisar chave
            </Button>
          )}
          {invoice !== undefined && (
            <Button variant="outline" onClick={() => onOpenDanfe(invoice)}>
              Visualizar DANFe
            </Button>
          )}
        </div>
      </div>
      <div id={tableId} className={styles.details} hidden={!isOpen || !comparisons.length}>
        <table>
          <thead>
            <tr>
              <th scope="col">Informação</th>
              <th scope="col">Na chave</th>
              <th scope="col">No XML</th>
              <th scope="col">Resultado</th>
            </tr>
          </thead>
          <tbody>
            {comparisons.map(({ label, inKey, inXml, result }) => (
              <tr key={label} data-result={result}>
                <th scope="row">{label}</th>
                <td>{inKey || 'Ausente'}</td>
                <td>{inXml || 'Ausente'}</td>
                <td>
                  <span className={styles.check} data-level={RESULTS[result].level}>
                    <Icon name={RESULTS[result].level} />
                    <span>{RESULTS[result].text}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

const RESULTS = {
  match: { level: 'success', text: 'Confere' },
  different: { level: 'error', text: 'Diferente' },
  missing: { level: 'warning', text: 'Ausente' },
} as const

function Totals({ comparisons }: { comparisons: KeyComparison[] }) {
  const count = (result: KeyComparison['result']) => comparisons.filter((item) => item.result === result).length
  const different = count('different')
  const missing = count('missing')
  if (!different && !missing) {
    return (
      <span className={styles.check} data-level="success">
        <Icon name="success" />
        Confere com o XML
      </span>
    )
  }
  return (
    <>
      {different > 0 && (
        <span className={styles.check} data-level="error">
          <Icon name="error" />
          {plural(different, 'diferença no XML', 'diferenças no XML')}
        </span>
      )}
      {missing > 0 && (
        <span className={styles.check} data-level="warning">
          <Icon name="warning" />
          {plural(missing, 'dado ausente', 'dados ausentes')}
        </span>
      )}
    </>
  )
}
