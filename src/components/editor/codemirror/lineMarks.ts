import { RangeSet, StateEffect, StateField, type EditorState, type Range } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, gutterLineClass } from '@codemirror/view'

/** Linhas destacadas no editor, a partir de 1. */
export interface LineMarks {
  invalid: number[]
  warning: number[]
}

export const setLineMarks = StateEffect.define<LineMarks>()

class LineClass extends GutterMarker {
  elementClass: string

  constructor(elementClass: string) {
    super()
    this.elementClass = elementClass
  }
}

const STYLES = {
  invalid: { line: Decoration.line({ class: 'cm-invalidLine' }), gutter: new LineClass('cm-invalidLine') },
  warning: { line: Decoration.line({ class: 'cm-warningLine' }), gutter: new LineClass('cm-warningLine') },
}

function buildMarks(state: EditorState, { invalid, warning }: LineMarks) {
  const kinds = new Map<number, keyof typeof STYLES>()
  for (const line of warning) kinds.set(line, 'warning')
  for (const line of invalid) kinds.set(line, 'invalid')

  const lines: Range<Decoration>[] = []
  const gutter: Range<GutterMarker>[] = []
  for (const [line, kind] of kinds) {
    if (line > state.doc.lines) continue // o texto mudou depois da conferência
    const { from } = state.doc.line(line)
    lines.push(STYLES[kind].line.range(from))
    gutter.push(STYLES[kind].gutter.range(from))
  }
  return { lines: RangeSet.of(lines, true), gutter: RangeSet.of(gutter, true) }
}

export const lineMarks = StateField.define({
  create: () => ({
    lines: RangeSet.empty as RangeSet<Decoration>,
    gutter: RangeSet.empty as RangeSet<GutterMarker>,
  }),
  update(marks, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setLineMarks)) return buildMarks(transaction.state, effect.value)
    }
    if (!transaction.docChanged) return marks
    return { lines: marks.lines.map(transaction.changes), gutter: marks.gutter.map(transaction.changes) }
  },
  provide: (field) => [
    EditorView.decorations.from(field, (marks) => marks.lines),
    gutterLineClass.from(field, (marks) => marks.gutter),
  ],
})
