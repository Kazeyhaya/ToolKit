import { useDeferredValue, useMemo } from 'react'
import { buildDanfe, readInvoices } from '../../core/nfe/danfe'
import { FileButton } from '../editor/FileButton'
import { EXAMPLE_XML } from '../../core/xml/example'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { DanfeDocument } from './DanfeDocument'
import styles from './DanfeViewer.module.css'

const XML_FILES = '.xml,.txt,text/xml,application/xml'

interface DanfeViewerProps {
  xml: string
  /** Posição da nota, quando o XML é um lote. */
  invoice: number
  onXmlChange: (xml: string) => void
  onInvoiceChange: (invoice: number) => void
  onOpenXmlTool: () => void
}

/** Visualização técnica da nota. Não imprime nem exporta: não é um DANFE. */
export function DanfeViewer({ xml, invoice, onXmlChange, onInvoiceChange, onOpenXmlTool }: DanfeViewerProps) {
  const source = useDeferredValue(xml)
  const reading = useMemo(() => readInvoices(source), [source])
  const danfe = useMemo(() => {
    if (reading.status !== 'done') return null
    const { root, invoices } = reading
    return buildDanfe(root, invoices[Math.min(invoice, invoices.length - 1)])
  }, [reading, invoice])

  return (
    <div className={styles.viewer}>
      <div className={styles.banner}>
        <strong>VISUALIZAÇÃO TÉCNICA — SEM VALIDADE FISCAL</strong>
        <span>Não é um DANFE e não o substitui.</span>
        {reading.status === 'done' && (
          <div className={styles.actions}>
            {reading.invoices.length > 1 && (
              <select
                className={styles.select}
                aria-label="Nota do lote"
                value={Math.min(invoice, reading.invoices.length - 1)}
                onChange={(event) => onInvoiceChange(Number(event.target.value))}
              >
                {reading.invoices.map(({ label }, index) => (
                  <option key={index} value={index}>
                    {label} ({index + 1} de {reading.invoices.length})
                  </option>
                ))}
              </select>
            )}
            <Button onClick={onOpenXmlTool}>Ver o XML</Button>
            <FileButton accept={XML_FILES} onLoad={onXmlChange} />
          </div>
        )}
      </div>

      <div className={styles.scroll}>
        {danfe ? (
          // A chave volta as listas ao tamanho inicial quando a nota muda.
          <DanfeDocument key={`${danfe.label}:${invoice}`} danfe={danfe} />
        ) : (
          <div className={styles.empty}>
            {reading.status === 'failed' ? (
              <p className={styles.failure} role="status">
                <Icon name="error" size={18} />
                <span>{reading.message}</span>
              </p>
            ) : (
              <p>
                A nota aparece aqui assim que houver um XML. O que você colar em “Validar XML” também é usado nesta tela, e
                nada sai do seu computador.
              </p>
            )}
            <div className={styles.start}>
              <FileButton accept={XML_FILES} onLoad={onXmlChange} />
              <Button variant="outline" onClick={onOpenXmlTool}>
                {reading.status === 'failed' ? 'Corrigir em Validar XML' : 'Colar em Validar XML'}
              </Button>
              {reading.status === 'empty' && (
                <Button variant="outline" onClick={() => onXmlChange(EXAMPLE_XML)}>
                  Usar exemplo
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
