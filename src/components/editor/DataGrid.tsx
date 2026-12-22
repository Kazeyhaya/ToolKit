import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { columnName } from '../../core/excel/references'
import { measureGrid, textWidth, type Grid } from '../../core/grid'
import { watchScrollShadows } from '../../utils/scrollShadows'
import styles from './DataGrid.module.css'

interface DataGridProps {
  /** Nome da tabela para leitores de tela. */
  label: string
  grid: Grid
  /** Posições das linhas encontradas na busca. null = todas. */
  found: number[] | null
  /** Linhas com erro, contadas a partir de 1. */
  invalid?: number[]
  /** Com as cores do arquivo .xlsx. */
  isSheet?: boolean
  /** Ctrl+F: a busca do navegador não acha as linhas que ainda não apareceram. */
  onSearch: () => void
}

/** Igual ao `height` das linhas no CSS. */
const ROW_HEIGHT = 27
/** Linhas a mais, acima e abaixo, para não piscar ao rolar. */
const EXTRA_ROWS = 10

/** Uma tabela como no Excel: letras nas colunas, números nas linhas e cabeçalho fixo. Só desenha as linhas visíveis. */
export function DataGrid({ label, grid, found, invalid, isSheet, onSearch }: DataGridProps) {
  const { columns, rows, hasHeader } = grid
  const frameRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState({ first: 0, count: 40 })
  const widths = useMemo(() => measureGrid(grid), [grid])
  const digits = String(rows.length + 1).length
  const chars = widths.reduce((sum, width) => sum + width, digits)
  const marked = useMemo(() => new Set(invalid), [invalid])

  const total = found?.length ?? rows.length
  const firstRow = hasHeader ? 2 : 1
  const start = Math.max(0, Math.min(visible.first, total - visible.count))
  const end = Math.min(total, start + visible.count)

  const measure = () => {
    const { scrollTop, clientHeight } = scrollerRef.current!
    const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT / EXTRA_ROWS) * EXTRA_ROWS - EXTRA_ROWS)
    const count = Math.ceil(clientHeight / ROW_HEIGHT) + EXTRA_ROWS * 3
    setVisible((current) => (current.first === first && current.count === count ? current : { first, count }))
  }

  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure)
    observer.observe(scrollerRef.current!)
    return () => observer.disconnect()
  }, [])

  // Degradê na borda quando há coluna ou linha escondida. Observa a tabela, que muda de tamanho com os dados.
  useLayoutEffect(() => watchScrollShadows(frameRef.current!, scrollerRef.current!, scrollerRef.current!.querySelector('table')), [])

  const body = []
  for (let position = start; position < end; position++) {
    const index = found ? found[position] : position
    body.push(
      <tr
        key={index}
        aria-rowindex={index + firstRow}
        data-odd={position % 2 === 0 || undefined}
        data-invalid={marked.has(index + 1) || undefined}
      >
        <th scope="row">{index + firstRow}</th>
        {columns.map(({ kind, show }, column) => {
          const cell = rows[index][column] ?? ''
          const text = show ? show(cell) : cell
          return (
            <td key={column} data-kind={kind} title={textWidth(text) > widths[column] || text.includes('\n') ? text : undefined}>
              {text.replaceAll('\n', ' ↵ ')}
            </td>
          )
        })}
      </tr>,
    )
  }

  return (
    <div ref={frameRef} className={styles.frame}>
      <div
        ref={scrollerRef}
        className={styles.scroller}
        data-sheet={isSheet || undefined}
        role="region"
        aria-label={label}
        tabIndex={0}
        onScroll={measure}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
            event.preventDefault()
            onSearch()
          }
        }}
      >
        <table
          className={styles.table}
          style={{ '--chars': chars, '--columns': widths.length + 1 } as CSSProperties}
          aria-rowcount={rows.length + firstRow - 1}
        >
          <colgroup>
            <col style={{ '--chars': digits } as CSSProperties} />
            {widths.map((width, index) => (
              <col key={index} style={{ '--chars': width } as CSSProperties} />
            ))}
          </colgroup>
          <thead>
            <tr className={styles.letters} aria-hidden="true">
              <th />
              {columns.map((_, index) => (
                <th key={index}>{columnName(index)}</th>
              ))}
            </tr>
            {hasHeader && (
              <tr className={styles.names} aria-rowindex={1}>
                <th>1</th>
                {columns.map(({ name }, index) => (
                  <th key={index} scope="col" title={textWidth(name) > widths[index] ? name : undefined}>
                    {name}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {start > 0 && <tr style={{ height: start * ROW_HEIGHT }} />}
            {body}
            {end < total && <tr style={{ height: (total - end) * ROW_HEIGHT }} />}
          </tbody>
        </table>
        {!total && <p className={styles.nothing}>{found ? 'Nenhuma linha com esse texto.' : 'Só o cabeçalho, sem linhas.'}</p>}
      </div>
    </div>
  )
}
