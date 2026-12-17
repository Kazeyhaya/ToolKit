import { foldService, HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { RangeSetBuilder, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { Tag } from '@lezer/highlight'
import { jsonParser, type JsonTokenKind } from '../../../core/json/jsonHighlight'

/** Cores, setas e linhas-guia do JSON. */

const TOKENS: Record<JsonTokenKind, Tag> = {
  name: Tag.define('name'),
  string: Tag.define('string'),
  number: Tag.define('number'),
  literal: Tag.define('literal'),
  punctuation: Tag.define('punctuation'),
}

const colors = HighlightStyle.define([
  { tag: TOKENS.name, color: 'var(--json-name)', fontWeight: '600' },
  { tag: TOKENS.string, color: 'var(--sql-string)' },
  { tag: TOKENS.number, color: 'var(--sql-number)' },
  { tag: TOKENS.literal, color: 'var(--sql-keyword)' },
  { tag: TOKENS.punctuation, color: 'var(--muted)' },
])

/** Em um JSON organizado, o grupo vai da linha que abre até a próxima com o mesmo recuo. */
const groups = foldService.of((state, start) => {
  const opening = state.doc.lineAt(start)
  if (!/[{[]$/.test(opening.text)) return null
  const indent = opening.text.search(/\S/)
  let position = opening.to + 1
  for (const text of state.doc.iterLines(opening.number + 1)) {
    const current = text.search(/\S/)
    if (current >= 0 && current <= indent) {
      return /[}\]]/.test(text[current]) ? { from: opening.to, to: position + current } : null
    }
    position += text.length + 1
  }
  return null
})

/** Recuo de uma linha, em colunas. */
const indentOf = (text: string, tabSize: number) =>
  [...(/^[ \t]*/.exec(text)?.[0] ?? '')].reduce((columns, char) => columns + (char === '\t' ? tabSize : 1), 0)

/** Uma linha vertical por nível, para ver o que está dentro de quê. */
function buildGuides({ state, visibleRanges }: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  // Organizado, o segundo nível começa na segunda linha: é ela que diz o tamanho do recuo.
  const step = state.doc.lines > 1 ? indentOf(state.doc.line(2).text, state.tabSize) : 0
  if (!step) return Decoration.none
  for (const { from, to } of visibleRanges) {
    for (let position = from; position <= to; ) {
      const line = state.doc.lineAt(position)
      const indent = indentOf(line.text, state.tabSize)
      if (indent) {
        const style = `--guide-step: ${step}ch; --guide-width: ${indent}ch`
        builder.add(line.from, line.from, Decoration.line({ class: 'cm-guides', attributes: { style } }))
      }
      position = line.to + 1
    }
  }
  return builder.finish()
}

const guides = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = buildGuides(view)
    }
    update({ view, docChanged, viewportChanged }: ViewUpdate) {
      if (docChanged || viewportChanged) this.decorations = buildGuides(view)
    }
  },
  { decorations: (plugin) => plugin.decorations },
)

const guidesTheme = EditorView.theme({
  '.cm-guides': {
    backgroundImage:
      'repeating-linear-gradient(to right, color-mix(in srgb, var(--line-strong) 60%, transparent) 0 1px, transparent 1px var(--guide-step))',
    backgroundOrigin: 'content-box',
    backgroundRepeat: 'no-repeat',
    backgroundSize: 'var(--guide-width) 100%',
  },
})

export const jsonLanguage: Extension = [
  StreamLanguage.define({ ...jsonParser, tokenTable: TOKENS }),
  syntaxHighlighting(colors),
  groups,
  guides,
  guidesTheme,
]
