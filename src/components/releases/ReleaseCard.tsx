import { formatDate, parseDate, today } from '../../core/dates/dates'
import { describeAge, isDownload, isNew, type Release } from '../../core/releases/releases'
import { ButtonLink } from '../ui/ButtonLink'
import { CopyValue } from '../ui/CopyValue'
import styles from './ReleaseCard.module.css'
import { findSystemIcon, initialsOf } from './systemIcons'

/** Um sistema: ícone, versão, quando saiu e, ao lado, o download. */
export function ReleaseCard({ release, hasDates }: { release: Release; hasDates: boolean }) {
  const { name, version, date, link, hasBadLink, address } = release
  const icon = findSystemIcon(name)
  const written = date && parseDate(date)
  const age = date && describeAge(date, today())

  return (
    <li className={styles.card}>
      {icon ? (
        <img className={styles.icon} src={icon} alt="" width={52} height={52} />
      ) : (
        <span className={styles.initials} aria-hidden="true">
          {initialsOf(name)}
        </span>
      )}
      <div className={styles.details}>
        <h2>
          {name}
          {isNew(release, today()) && <span className={styles.new}>Nova</span>}
        </h2>
        {version ? (
          <p className={styles.version}>
            <span>{version}</span>
            <CopyValue label={`a versão de ${name}`} value={version} />
          </p>
        ) : (
          <p className={styles.missing}>Versão não informada</p>
        )}
        {/* Sem a coluna de data na planilha, "Data não informada" em todos só atrapalha. */}
        {hasDates && (
          <p className={styles.date}>{written ? `${formatDate(written)}${age && `, ${age}`}` : 'Data não informada'}</p>
        )}
        {address && (
          <p className={styles.address} title="O endereço muda para cada cliente">
            {address}
          </p>
        )}
      </div>
      {link ? (
        isDownload(link) ? (
          <ButtonLink href={link} icon="download" label={`Baixar ${name} ${version}`}>
            Baixar
          </ButtonLink>
        ) : (
          <ButtonLink href={link} icon="external" label={`Abrir ${name}`}>
            Abrir
          </ButtonLink>
        )
      ) : (
        hasBadLink && <p className={styles.badLink}>O link da planilha não é válido</p>
      )}
    </li>
  )
}
