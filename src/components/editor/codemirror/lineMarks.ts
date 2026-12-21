import { RangeSet, StateEffect, StateField, type EditorState, type Range } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, gutterLineClass, WidgetType } from '@codemirror/view'

/** Linhas destacadas no editor, a partir de 1. */
export interface LineMarks {
  invalid: number[]
  warning: number[]
  /** Linhas incluídas, como no "Comparar SQL". */
  added?: number[]
  /** Mensagens escritas logo abaixo da linha, como no modo de análise do XML. */
  notes?: LineNote[]
  /** Trechos achados pela busca, como posições no texto. */
  found?: [from: number, to: number][]
  /** O trecho achado em que a busca está agora. */
  current?: [from: number, to: number]
}

export interface LineNote {
  line: number
  level: 'error' | 'warning' | 'info'
  text: string
}

/** A mensagem embaixo da linha. Não é texto do editor: não é copiada nem editada. */
class NoteWidget extends WidgetType {
  readonly note: LineNote

  constructor(note: LineNote) {
    super()
    this.note = note
  }

  eq(other: NoteWidget) {
    return other.note.level === this.note.level && other.note.text === this.note.text
  }

  toDOM() {
    const element = document.createElement('div')
    element.className = `cm-lineNote cm-lineNote-${this.note.level}`
    element.textContent = this.note.text
    return element
  }
}

const FOUND = Decoration.mark({ class: 'cm-foundText' })
const CURRENT = Decoration.mark({ class: 'cm-foundText cm-foundCurrent' })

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
  added: { line: Decoration.line({ class: 'cm-addedLine' }), gutter: new LineClass('cm-addedLine') },
}

function buildMarks(state: EditorState, { invalid, warning, added = [], notes = [], found = [], current }: LineMarks) {
  const kinds = new Map<number, keyof typeof STYLES>()
  for (const line of added) kinds.set(line, 'added')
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
  for (const note of notes) {
    if (note.line > state.doc.lines) continue
    const widget = Decoration.widget({ widget: new NoteWidget(note), block: true, side: 1 })
    lines.push(widget.range(state.doc.line(note.line).to))
  }
  const length = state.doc.length
  for (const [from, to] of found) {
    const isCurrent = current?.[0] === from && current[1] === to
    if (to <= length && from < to) lines.push((isCurrent ? CURRENT : FOUND).range(from, to))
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
