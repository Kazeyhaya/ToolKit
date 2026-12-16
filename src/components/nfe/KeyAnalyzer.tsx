import { useMemo } from 'react'
import { analyzeKey, groupKey, KEY_STATUS_LABELS, type KeyAnalysis } from '../../core/nfe/accessKey'
import { extractKeys } from '../../core/nfe/extractKeys'
import { plural } from '../../core/text'
import { useCopy } from '../../hooks/useCopy'
import { CopyButton } from '../editor/CopyButton'
import { BigField } from '../ui/BigField'
import { Button } from '../ui/Button'
import { CopyValue } from '../ui/CopyValue'
import { Icon } from '../ui/Icon'
import styles from './KeyAnalyzer.module.css'

const EXAMPLE = '35261211222333000181550010000012341481516234'

interface KeyAnalyzerProps {
  text: string
  onChange: (text: string) => void
  /** Leva o texto ao formatador, quando há mais de uma chave. */
  onOpenList: (text: string) => void
}

/** Separa a chave de acesso nos componentes e explica cada um. */
export function KeyAnalyzer({ text, onChange, onOpenList }: KeyAnalyzerProps) {
  const { analysis, count } = useMemo(() => {
    const { keys } = extractKeys(text)
    const typed = text.trim() ? analyzeKey(text.replace(/\D/g, '')) : null
    return { analysis: keys[0] ?? typed, count: keys.length }
  }, [text])

  /** A chave completa aparece em grupos de 4, mais fácil de conferir com o papel. */
  const change = (next: string) => {
    const { keys } = extractKeys(next)
    onChange(keys.length === 1 && keys[0].parts.length ? groupKey(keys[0].key) : next)
  }

  return (
    <div className={styles.tool}>
      <div className={styles.search}>
        <BigField
          label="Chave de acesso"
          value={text}
          placeholder="0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000"
          hint="Cole com ou sem espaços e pontos. A chave não sai do seu computador."
          invalid={analysis !== null && analysis.status !== 'valid'}
          onChange={change}
          onClear={() => onChange('')}
        />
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
            <p>UF, data, emitente, modelo, série, número e dígito verificador aparecem aqui, cada um com o significado.</p>
            <Button variant="outline" onClick={() => change(EXAMPLE)}>
              Ver um exemplo
            </Button>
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
        <>
          <p className={styles.strip} aria-hidden="true">
            {parts.map(({ id, value, label, problem }) => (
              <span key={id} title={label} data-problem={Boolean(problem)}>
                {value}
              </span>
            ))}
          </p>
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
        </>
      )}
    </>
  )
}
