import { useState } from 'react'
import { filterReleases, listReleases } from '../../core/releases/releases'
import { SHEET_URL, SHEET_VIEW_URL } from '../../core/releases/source'
import { useCopy } from '../../hooks/useCopy'
import { useReleases } from '../../hooks/useReleases'
import { CopyButton } from '../editor/CopyButton'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { TextField } from '../ui/TextField'
import { ReleaseCard } from './ReleaseCard'
import styles from './ReleasesTool.module.css'

/** Ferramenta "Versões": a última versão de cada sistema, lida de uma planilha do Google. */
export function ReleasesTool() {
  if (SHEET_URL) return <ReleaseList />
  return (
    <div className={styles.empty}>
      <EmptyState icon="package" title="A planilha de versões ainda não foi ligada">
        Informe o link dela na variável VITE_RELEASES_URL antes do build.
      </EmptyState>
    </div>
  )
}

const formatTime = (time: number) => new Date(time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function ReleaseList() {
  const { saved, status, reload } = useReleases()
  const { status: copyStatus, copy } = useCopy()
  const [search, setSearch] = useState('')

  const isLoading = status.name === 'loading'
  if (!saved?.releases.length) {
    return (
      <div className={styles.empty}>
        {isLoading ? (
          <EmptyState icon="package" title="Buscando as versões…" />
        ) : (
          <EmptyState
            icon={status.name === 'failed' ? 'error' : 'package'}
            tone={status.name === 'failed' ? 'error' : 'normal'}
            title={status.name === 'failed' ? status.message : 'A planilha não tem nenhum sistema'}
            actions={
              <Button variant="outline" icon="reset" onClick={reload}>
                Tentar de novo
              </Button>
            }
          />
        )}
      </div>
    )
  }

  const shown = filterReleases(saved.releases, search)
  const hasDates = saved.releases.some(({ date }) => date)
  return (
    <div className={styles.tool}>
      <section className={styles.bar} aria-label="Opções">
        <div className={styles.search}>
          <TextField label="Procurar sistema" placeholder="Ex.: monitor" value={search} onChange={setSearch} />
        </div>
        <p className={styles.read} role="status">
          {status.name === 'failed' ? (
            <span className={styles.failed}>
              <Icon name="warning" />
              {status.message} Esta é a lista de {formatTime(saved.readAt)}.
            </span>
          ) : isLoading ? (
            'Atualizando…'
          ) : (
            `Lido da planilha em ${formatTime(saved.readAt)}`
          )}
        </p>
        {SHEET_VIEW_URL && (
          <ButtonLink href={SHEET_VIEW_URL} icon="external" label="Abrir a planilha de versões em outra aba">
            Ver a planilha
          </ButtonLink>
        )}
        <Button variant="outline" icon="reset" disabled={isLoading} onClick={reload}>
          Atualizar
        </Button>
        <CopyButton
          label="Copiar lista"
          status={copyStatus}
          disabled={!shown.length}
          onCopy={() => void copy(listReleases(shown))}
        />
      </section>
      {shown.length ? (
        <ul className={styles.list}>
          {shown.map((release) => (
            <ReleaseCard key={release.name} release={release} hasDates={hasDates} />
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <EmptyState
            icon="search"
            title={`Nenhum sistema com "${search.trim()}"`}
            actions={
              <Button variant="outline" onClick={() => setSearch('')}>
                Ver todos
              </Button>
            }
          />
        </div>
      )}
    </div>
  )
}
