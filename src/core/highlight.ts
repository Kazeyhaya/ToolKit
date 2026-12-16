export type SqlTokenKind = 'keyword' | 'string' | 'number' | 'plain'

export interface SqlToken {
  kind: SqlTokenKind
  text: string
}

const KEYWORDS =
  'select|from|where|and|or|not|in|update|set|case|when|then|end|null|begin|start|transaction|commit|rollback|date|is|like|between'

const PATTERN = new RegExp(
  `('(?:[^']|'')*')|\\b(${KEYWORDS})\\b|\\b(\\d+(?:\\.\\d+)?)\\b`,
  'gi',
)

/** Separa o SQL em trechos para colorir. Juntar os textos devolve o SQL original. */
export function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = []
  let position = 0
  for (const match of sql.matchAll(PATTERN)) {
    if (match.index > position) {
      tokens.push({ kind: 'plain', text: sql.slice(position, match.index) })
    }
    const kind = match[1] ? 'string' : match[2] ? 'keyword' : 'number'
    tokens.push({ kind, text: match[0] })
    position = match.index + match[0].length
  }
  if (position < sql.length) tokens.push({ kind: 'plain', text: sql.slice(position) })
  return tokens
}
