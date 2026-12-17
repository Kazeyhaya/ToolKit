import { xml } from '@codemirror/lang-xml'
import {
  codeFolding,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  StreamLanguage,
  syntaxHighlighting,
} from '@codemirror/language'
import { EditorState, type Extension } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import { Tag, tags } from '@lezer/highlight'
import { dataParser, formulaParser, sqlParser, type SqlTokenKind } from '../../../core/sqlHighlight'
import { jsonLanguage } from './jsonLanguage'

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

const xmlColors = HighlightStyle.define([
  { tag: tags.tagName, color: 'var(--xml-tag)' },
  { tag: [tags.angleBracket, tags.definitionOperator], color: 'var(--muted)' },
  { tag: tags.attributeName, color: 'var(--xml-attribute)' },
  { tag: tags.attributeValue, color: 'var(--sql-string)' },
  { tag: [tags.comment, tags.processingInstruction, tags.documentMeta], color: 'var(--sql-comment)' },
  { tag: tags.invalid, color: 'var(--danger)' },
])

/** Setas na margem para recolher os grupos. */
const folding: Extension = [
  codeFolding(),
  foldGutter({ openText: '▾', closedText: '▸' }),
  keymap.of(foldKeymap),
]

const xmlLanguage: Extension = [
  xml({ autoCloseTags: false }),
  syntaxHighlighting(xmlColors),
  folding,
]

export type EditorLanguage = 'sql' | 'data' | 'xml' | 'json' | 'formula'

const LANGUAGES: Record<EditorLanguage, Extension> = {
  sql: StreamLanguage.define({ ...sqlParser, tokenTable }),
  data: StreamLanguage.define({ ...dataParser, tokenTable }),
  xml: xmlLanguage,
  json: [jsonLanguage, folding],
  formula: StreamLanguage.define({ ...formulaParser, tokenTable }),
}

/** Nos dados, o Tab separa colunas do Excel: largo o bastante para alinhar os valores. */
const TAB_SIZE: Record<EditorLanguage, number> = { sql: 4, data: 12, xml: 4, json: 4, formula: 4 }

export const languageExtension = (language: EditorLanguage): Extension => [
  LANGUAGES[language],
  EditorState.tabSize.of(TAB_SIZE[language]),
  syntaxHighlighting(colors),
]
