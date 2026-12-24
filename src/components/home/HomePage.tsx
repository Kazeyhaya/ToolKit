import { useMemo, useState } from 'react'
import { recommendTools } from '../../core/recommend'
import type { Mode, ToolMode } from '../../core/types'
import { NEEDS } from '../help/helpContent'
import { findTool, TOOL_GROUPS } from '../layout/tools'
import { Icon } from '../ui/Icon'
import { buildCatalog } from './catalog'
import styles from './HomePage.module.css'

/** Atalhos mostrados antes de a pessoa digitar: uma necessidade comum de cada frente. */
const FEATURED: ToolMode[] = ['select', 'in', 'csv', 'xml', 'documents', 'taxes', 'ncm', 'json']

/** Quantas indicações aparecem de uma vez. */
const MAX_RESULTS = 6

/** Tela inicial: a pessoa diz o que precisa e o ToolKit indica e abre a ferramenta certa. */
export function HomePage({ onOpenTool }: { onOpenTool: (mode: Mode) => void }) {
  const catalog = useMemo(() => buildCatalog(), [])
  const [query, setQuery] = useState('')
  const results = useMemo(() => recommendTools(query, catalog).slice(0, MAX_RESULTS), [query, catalog])
  const searching = query.trim().length > 0

  const suggestions = FEATURED.flatMap((mode) => NEEDS.find((item) => item.mode === mode) ?? [])

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <h1>O que você precisa fazer?</h1>
        <p>Descreva em poucas palavras — como "arrumar um CSV" ou "validar CPF" — e o ToolKit leva você à ferramenta certa.</p>
        <div className={styles.search}>
          <Icon name="search" size={20} />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && results[0]) onOpenTool(results[0].mode as ToolMode)
            }}
            placeholder="Ex.: transformar um CSV em planilha"
            aria-label="O que você precisa fazer?"
          />
        </div>
      </section>

      {searching ? (
        results.length > 0 ? (
          <section className={styles.block} aria-label="Ferramentas indicadas">
            <h2>Ferramentas indicadas</h2>
            <ul className={styles.results}>
              {results.map(({ mode, reason }) => {
                const tool = findTool(mode as Mode)
                return (
                  <li key={mode}>
                    <button type="button" className={styles.result} onClick={() => onOpenTool(mode as ToolMode)}>
                      <Icon name={tool.icon} size={22} />
                      <span className={styles.text}>
                        <strong>{tool.label}</strong>
                        <small>{reason || tool.description}</small>
                      </span>
                      <span className={styles.go}>
                        <Icon name="arrowRight" size={20} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ) : (
          <section className={styles.empty} aria-label="Sem resultados">
            <p>
              Não encontrei uma ferramenta para <strong>“{query.trim()}”</strong>.
            </p>
            <button type="button" onClick={() => onOpenTool('help')}>
              Ver todas as ferramentas na Ajuda
            </button>
          </section>
        )
      ) : (
        <section className={styles.block} aria-label="Comece por aqui">
          <h2>Comece por aqui</h2>
          <ul className={styles.chips}>
            {suggestions.map(({ need, mode }) => {
              const tool = findTool(mode)
              return (
                <li key={need}>
                  <button type="button" onClick={() => onOpenTool(mode)}>
                    <Icon name={tool.icon} size={18} />
                    <span>{need}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className={styles.block} aria-label="Todas as ferramentas">
        <h2>Todas as ferramentas</h2>
        {TOOL_GROUPS.map(({ title, tools }) => (
          <div key={title} className={styles.group}>
            <h3>{title}</h3>
            <ul className={styles.tools}>
              {tools.map((tool) => (
                <li key={tool.value}>
                  <button type="button" className={styles.result} onClick={() => onOpenTool(tool.value)}>
                    <Icon name={tool.icon} size={20} />
                    <span className={styles.text}>
                      <strong>{tool.label}</strong>
                      <small>{tool.description}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  )
}
