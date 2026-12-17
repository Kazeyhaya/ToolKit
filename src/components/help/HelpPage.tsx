import type { ToolMode } from '../../core/types'
import { SHORTCUTS } from '../layout/shortcuts'
import { findTool, TOOL_GROUPS } from '../layout/tools'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { GENERAL_HELP, NEEDS, TOOL_HELP } from './helpContent'
import styles from './HelpPage.module.css'
import { HelpSteps } from './HelpSteps'

/** Página "Ajuda": o que o site faz, ferramenta por ferramenta. */
export function HelpPage({ onOpenTool }: { onOpenTool: (mode: ToolMode) => void }) {
  return (
    <div className={styles.page}>
      <section className={styles.card} aria-labelledby="ajuda-preciso">
        <h2 id="ajuda-preciso">O que você precisa fazer?</h2>
        <ul className={styles.needs}>
          {NEEDS.map(({ need, mode }) => {
            const { label, icon } = findTool(mode)
            return (
              <li key={need}>
                <button type="button" onClick={() => onOpenTool(mode)}>
                  <Icon name={icon} size={20} />
                  <span>
                    {need}
                    <small>{label}</small>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <section className={styles.card} aria-labelledby="ajuda-geral">
        <h2 id="ajuda-geral">Como o site funciona</h2>
        <dl className={styles.general}>
          {GENERAL_HELP.map(({ title, text }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.hint}>
          Em cada ferramenta, o ícone <Icon name="help" size={18} /> ao lado do nome abre a ajuda dela.
        </p>
      </section>

      {TOOL_GROUPS.map(({ title, tools }) => (
        <section key={title} className={styles.card} aria-label={title}>
          <h2>{title}</h2>
          <ul className={styles.tools}>
            {tools.map(({ value, label, icon, description }) => (
              <li key={value}>
                <header>
                  <Icon name={icon} size={20} />
                  <h3>{label}</h3>
                  <Button variant="outline" aria-label={`Abrir ${label}`} onClick={() => onOpenTool(value)}>
                    Abrir
                  </Button>
                </header>
                <p>{description}</p>
                <p className={styles.when}>{TOOL_HELP[value].when}</p>
                <details>
                  <summary>Como usar</summary>
                  <HelpSteps mode={value} />
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className={styles.card} aria-labelledby="ajuda-atalhos">
        <h2 id="ajuda-atalhos">Atalhos dos editores</h2>
        <dl className={styles.shortcuts}>
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys}>
              <dt>{keys}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
