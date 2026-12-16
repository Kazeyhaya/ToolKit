export type SqlTokenKind = 'comment' | 'keyword' | 'string' | 'number' | 'plain'

export interface SqlToken {
  kind: SqlTokenKind
  text: string
}

const KEYWORDS = [
  'select|distinct|top|from|where|and|or|not|in|exists|is|null|like|between|as|with|union|all|except|intersect',
  'left|right|full|inner|outer|cross|join|on|group|order|by|having|limit|offset|fetch|asc|desc|over|partition',
  'insert|into|values|update|set|delete|merge|using|returning|create|alter|drop|truncate|table|view|index',
  'case|when|then|else|end|begin|start|transaction|commit|rollback|declare|if|go|date',
].join('|')

const PATTERN = new RegExp(
  `(--[^\\n]*|/\\*[\\s\\S]*?\\*/)|('(?:[^']|'')*')|\\b(${KEYWORDS})\\b|\\b(\\d+(?:\\.\\d+)?)\\b`,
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
    const kind = match[1] ? 'comment' : match[2] ? 'string' : match[3] ? 'keyword' : 'number'
    tokens.push({ kind, text: match[0] })
    position = match.index + match[0].length
  }
  if (position < sql.length) tokens.push({ kind: 'plain', text: sql.slice(position) })
  return tokens
}
