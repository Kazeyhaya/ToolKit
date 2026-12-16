import { useDeferredValue, useMemo } from 'react'
import { analyzeKey, groupKey, KEY_STATUS_LABELS, type KeyAnalysis } from '../../core/nfe/accessKey'
import { extractKeys } from '../../core/nfe/extractKeys'
import { readXmlKeys } from '../../core/nfe/xmlKey'
import { plural } from '../../core/text'
import { useCopy } from '../../hooks/useCopy'
import { CopyButton } from '../editor/CopyButton'
import { FileButton } from '../editor/FileButton'
import { BigField } from '../ui/BigField'
import { Button } from '../ui/Button'
import { CopyValue } from '../ui/CopyValue'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import styles from './KeyAnalyzer.module.css'
import { XML_FILES } from './xmlFiles'

const EXAMPLE = '35261211222333000181550010000012341481516234'

interface KeyAnalyzerProps {
  /** null mostra a chave do XML. */
  typed: string | null
  onChange: (typed: string | null) => void
  /** O mesmo XML de "Validar XML". */
  xml: string
  onXmlChange: (xml: string) => void
  /** Posição da chave, quando o XML traz mais de uma. */
  selected: number
  onSelect: (index: number) => void
  /** Leva o texto ao formatador, quando há mais de uma chave. */
  onOpenList: (text: string) => void
}

/** Separa a chave de acesso nos componentes e explica cada um. */
export function KeyAnalyzer({
  typed,
  onChange,
  xml,
  onXmlChange,
  selected,
  onSelect,
  onOpenList,
}: KeyAnalyzerProps) {
  const source = useDeferredValue(xml)
  const { keys: xmlKeys, problem } = useMemo(() => readXmlKeys(source), [source])
  const index = Math.min(selected, xmlKeys.length - 1)
  const fromXml = typed === null ? xmlKeys[index] : undefined
  const text = typed ?? groupKey(fromXml?.key ?? '')

  const { analysis, count } = useMemo(() => {
    const { keys } = extractKeys(text)
    const partial = text.trim() ? analyzeKey(text.replace(/\D/g, '')) : null
    return { analysis: keys[0] ?? partial, count: keys.length }
  }, [text])

  /** A chave completa aparece em grupos de 4, mais fácil de conferir com o papel. */
  const change = (next: string) => {
    const { keys } = extractKeys(next)
    onChange(keys.length === 1 && keys[0].parts.length ? groupKey(keys[0].key) : next)
  }

  /** Um XML colado no campo é carregado como se viesse de "Validar XML". */
  const pasteXml = (pasted: string) => {
    const isXml = /^\uFEFF?\s*</.test(pasted)
    if (isXml) onXmlChange(pasted)
    return isXml
  }

  return (
    <div className={styles.tool}>
      <div className={styles.search}>
        <BigField
          label="Chave de acesso"
          value={text}
          placeholder="0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000"
          hint="Cole a chave, com ou sem espaços, ou o XML da nota. Nada sai do seu computador."
          invalid={analysis !== null && analysis.status !== 'valid'}
          onChange={change}
          onClear={() => onChange('')}
          onPaste={pasteXml}
        >
          <FileButton label="Abrir XML" variant="outline" accept={XML_FILES} onLoad={onXmlChange} />
        </BigField>
        {fromXml && (
          <div className={styles.source} role="status">
            {xmlKeys.length > 1 ? (
              <>
                <label htmlFor="nota-da-chave">Chave do XML carregado:</label>
                <select id="nota-da-chave" value={index} onChange={(event) => onSelect(Number(event.target.value))}>
                  {xmlKeys.map(({ label, key }, position) => (
                    <option key={position} value={position}>
                      {label} ({key ? `${position + 1} de ${xmlKeys.length}` : 'sem chave'})
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <p>{fromXml.invoice === undefined ? 'Chave citada no XML carregado.' : `Chave da ${fromXml.label}, do XML carregado.`}</p>
            )}
          </div>
        )}
        {typed === null && problem && (
          <p className={styles.source} data-problem="true" role="status">
            {problem}
          </p>
        )}
        {typed !== null && xmlKeys.length > 0 && (
          <div className={styles.source}>
            <Button variant="outline" onClick={() => onChange(null)}>
              Usar a chave do XML carregado
            </Button>
          </div>
        )}
        {count > 1 && (
          <p className={styles.several}>
            Há {plural(count, 'chave', 'chaves')} no texto. Esta é a primeira.
            <Button variant="outline" onClick={() => onOpenList(text)}>
              Ver todas no formatador
            </Button>
          </p>
        )}
      </div>
      <div className={styles.result}>
        {analysis ? (
          <Analysis analysis={analysis} />
        ) : (
          <div className={styles.empty}>
            <EmptyState
              icon="key"
              title="Cole uma chave para ver o que ela diz"
              actions={
                <Button variant="outline" onClick={() => change(EXAMPLE)}>
                  Ver um exemplo
                </Button>
              }
            >
              UF, data, emitente, modelo, série, número e dígito verificador aparecem aqui, cada um com o significado.
            </EmptyState>
          </div>
        )}
      </div>
    </div>
  )
}

function Analysis({ analysis: { key, status, reason, parts } }: { analysis: KeyAnalysis }) {
  const { status: copyStatus, copy } = useCopy()
  const level = status === 'valid' ? 'success' : 'error'
  return (
    <>
      <div className={styles.summary}>
        <header className={styles.header}>
          <div className={styles.verdict} role="status">
            <h2 className={styles.status} data-level={level}>
              <Icon name={level} size={22} />
              {KEY_STATUS_LABELS[status]}
            </h2>
            <p>{reason || 'O dígito verificador confere e todos os componentes são conhecidos.'}</p>
          </div>
          <CopyButton label="Copiar chave" status={copyStatus} disabled={!parts.length} onCopy={() => void copy(key)} />
        </header>
        {parts.length > 0 && (
          <p className={styles.strip} aria-hidden="true">
            {parts.map(({ id, value, label, problem }) => (
              <span key={id} title={label} data-problem={Boolean(problem)}>
                {value}
              </span>
            ))}
          </p>
        )}
      </div>
      {parts.length > 0 && (
        <dl className={styles.parts}>
          {parts.map(({ id, label, value, meaning, problem }) => (
            <div key={id} className={styles.part} data-problem={Boolean(problem)}>
              <dt>{label}</dt>
              <dd className={styles.value}>
                {value} <CopyValue label={label} value={value} />
              </dd>
              <dd className={styles.meaning}>
                <span>{meaning}</span>
                {id === 'issuer' && <CopyValue label={`${label} com pontuação`} value={meaning} />}
              </dd>
              {problem && id !== 'digit' && (
                <dd className={styles.problem}>
                  <Icon name="error" size={15} />
                  <span>{problem.charAt(0).toUpperCase() + problem.slice(1)}</span>
                </dd>
              )}
            </div>
          ))}
        </dl>
      )}
    </>
  )
}
