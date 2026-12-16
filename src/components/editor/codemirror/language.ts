import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { EditorState, type Extension } from '@codemirror/state'
import { Tag } from '@lezer/highlight'
import { dataParser, sqlParser, type SqlTokenKind } from '../../../core/sqlHighlight'

/** Liga a classificação de core/sqlHighlight.ts às cores de styles/tokens.css. */

const KINDS: Record<SqlTokenKind, { bold?: boolean }> = {
  select: { bold: true },
  insert: { bold: true },
  update: { bold: true },
  delete: { bold: true },
  keyword: {},
  type: {},
  function: {},
  table: { bold: true },
  column: {},
  string: {},
  number: {},
  comment: {},
  variable: {},
}

const kinds = Object.keys(KINDS) as SqlTokenKind[]
const tokenTable = Object.fromEntries(kinds.map((kind) => [kind, Tag.define(kind)]))

const colors = HighlightStyle.define(
  kinds.map((kind) => ({
    tag: tokenTable[kind],
    color: `var(--sql-${kind === 'variable' ? 'number' : kind})`,
    ...(KINDS[kind].bold && { fontWeight: '600' }),
  })),
)

export type EditorLanguage = 'sql' | 'data'

const LANGUAGES: Record<EditorLanguage, Extension> = {
  sql: StreamLanguage.define({ ...sqlParser, tokenTable }),
  data: StreamLanguage.define({ ...dataParser, tokenTable }),
}

/** Nos dados, o Tab separa colunas do Excel: largo o bastante para alinhar os valores. */
const TAB_SIZE: Record<EditorLanguage, number> = { sql: 4, data: 12 }

export const languageExtension = (language: EditorLanguage): Extension => [
  LANGUAGES[language],
  EditorState.tabSize.of(TAB_SIZE[language]),
  syntaxHighlighting(colors),
]
