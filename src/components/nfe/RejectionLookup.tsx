import { useDeferredValue, useMemo } from 'react'
import { plural } from '../../core/text'
import { rejectionHelp } from '../../core/xml/rejectionHelp'
import { KIND_LABELS, searchRejections, type Rejection, type RejectionIndex } from '../../core/xml/rejections'
import { useRejections } from '../../hooks/useRejections'
import { ButtonLink } from '../ui/ButtonLink'
import { CopyValue } from '../ui/CopyValue'
import { EmptyState } from '../ui/EmptyState'
import { Panel } from '../ui/Panel'
import { TextField } from '../ui/TextField'
import styles from './RejectionLookup.module.css'

interface RejectionLookupProps {
  query: string
  onQueryChange: (query: string) => void
}

/** Aba "Rejeições": o que quer dizer o cStat que a SEFAZ devolveu. */
export function RejectionLookup({ query, onQueryChange }: RejectionLookupProps) {
  const load = useRejections()
  if (load.name !== 'ready') {
    return (
      <Panel title="Rejeições da SEFAZ">
        <EmptyState
          icon={load.name === 'failed' ? 'error' : 'search'}
          tone={load.name === 'failed' ? 'error' : 'normal'}
          title={load.name === 'failed' ? 'A lista de rejeições não carregou' : 'Carregando a lista de rejeições…'}
        >
          {load.name === 'failed' ? 'Confira a conexão e abra a aba de novo.' : undefined}
        </EmptyState>
      </Panel>
    )
  }
  return <Results index={load.index} query={query} onQueryChange={onQueryChange} />
}

function Results({ index, query, onQueryChange }: RejectionLookupProps & { index: RejectionIndex }) {
  const deferred = useDeferredValue(query)
  const { items, total } = useMemo(() => searchRejections(index, deferred), [index, deferred])
  const date = index.date.split('-').reverse().join('/')
  const source = `${plural(index.items.length, 'código', 'códigos')} do ${index.source}, conferidos em ${date}.`

  return (
    <Panel
      title="Rejeições da SEFAZ"
      count={deferred.trim() ? total : undefined}
      description={total > items.length ? `Mostrando os primeiros ${items.length}. Escreva mais para filtrar.` : source}
    >
      <div className={styles.search}>
        <TextField
          label="Código ou texto"
          placeholder="ex.: 539, duplicidade, ou a mensagem inteira da SEFAZ"
          value={query}
          onChange={onQueryChange}
        />
      </div>
      {!deferred.trim() ? (
        <EmptyState icon="search" title="Procure pelo cStat ou pelo texto">
          Cole a mensagem que o sistema mostrou: o número é achado dentro dela. {source}
        </EmptyState>
      ) : !items.length ? (
        <EmptyState icon="search" title="Nenhum código encontrado">
          Tente menos palavras. A SEFAZ pode mandar o texto sem acento: aqui tanto faz.
        </EmptyState>
      ) : (
        <ol className={styles.results}>
          {items.map((item) => (
            <RejectionItem key={item.code} item={item} />
          ))}
        </ol>
      )}
    </Panel>
  )
}

function RejectionItem({ item }: { item: Rejection }) {
  const help = item.kind === 'rejeicao' || item.kind === 'denegacao' ? rejectionHelp(item.code) : null
  return (
    <li className={styles.result}>
      <span className={styles.code}>{item.code}</span>
      <div className={styles.body}>
        <p className={styles.text}>
          <span className={styles.kind} data-kind={item.kind}>
            {KIND_LABELS[item.kind]}
          </span>{' '}
          {item.text}
        </p>
        <p className={styles.source}>Fonte: {item.source}</p>
        {item.excluded && <p className={styles.note}>{item.excluded}</p>}
        {item.alternatives.length > 0 && (
          <details className={styles.alternatives}>
            <summary>{plural(item.alternatives.length, 'outro texto', 'outros textos')} para o mesmo código</summary>
            <p className={styles.source}>A SEFAZ usa o mesmo número em serviços diferentes. Confira qual serviço devolveu.</p>
            <ul>
              {item.alternatives.map(({ text, source }) => (
                <li key={`${source}:${text}`}>
                  {text} <span className={styles.source}>({source})</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className={styles.actions}>
        <CopyValue label={`o texto da rejeição ${item.code}`} value={`${item.code} - ${item.text}`} />
        {help && (
          <ButtonLink href={help.url} label={help.title}>
            {help.label}
          </ButtonLink>
        )}
      </div>
    </li>
  )
}
