import { indentUnit } from '@codemirror/language'
import { Annotation, Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView, placeholder as placeholderExtension } from '@codemirror/view'
import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { watchScrollShadows } from '../../utils/scrollShadows'
import styles from './CodeEditor.module.css'
import { languageExtension, type EditorLanguage } from './codemirror/language'
import { setLineMarks, type LineMarks } from './codemirror/lineMarks'
import { baseExtensions, minimapExtension, openSearch, tabExtension, type TabBehavior } from './codemirror/setup'

export interface CodeEditorHandle {
  /** Seleciona a linha (a partir de 1) e rola até ela. */
  goToLine: (line: number) => void
  /** Seleciona um trecho e rola até ele, sem tirar o foco de onde está. */
  select: (from: number, to: number) => void
  openSearch: () => void
}

interface CodeEditorProps {
  label: string
  value: string
  /** Sem ele, o editor é somente leitura. */
  onChange?: (value: string) => void
  language: EditorLanguage
  placeholder?: string
  tab?: TabBehavior
  /** Texto de um nível de recuo. */
  indent?: string
  wrap?: boolean
  minimap?: boolean
  marks?: LineMarks
  /** Linha do cursor, a partir de 1, sempre que ele muda de lugar. */
  onCursorLine?: (line: number) => void
  ref?: Ref<CodeEditorHandle>
}

const createSlots = () => ({
  label: new Compartment(),
  language: new Compartment(),
  placeholder: new Compartment(),
  readOnly: new Compartment(),
  tab: new Compartment(),
  indent: new Compartment(),
  wrap: new Compartment(),
  minimap: new Compartment(),
})

/** Marca a troca de texto que veio da propriedade `value`: ela não é uma edição de quem usa. */
const fromProp = Annotation.define<boolean>()

/** Editor de código: numeração, busca, vários cursores, recuo e minimapa. */
export function CodeEditor({
  label,
  value,
  onChange,
  language,
  placeholder = '',
  tab = 'focus',
  indent = '  ',
  wrap = false,
  minimap = false,
  marks,
  onCursorLine,
  ref,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const [slots] = useState(createSlots)
  const readOnly = !onChange

  const emitChange = useEffectEvent((text: string) => onChange?.(text))
  const emitCursor = useEffectEvent((line: number) => onCursorLine?.(line))

  // O editor nasce vazio; os efeitos seguintes aplicam cada propriedade, agora e quando mudarem.
  useEffect(() => {
    const view = new EditorView({
      parent: hostRef.current!,
      state: EditorState.create({
        extensions: [
          ...Object.values(slots).map((slot) => slot.of([])),
          baseExtensions,
          EditorView.updateListener.of((update) => {
            const isTyped = update.transactions.some((transaction) => !transaction.annotation(fromProp))
            if (update.docChanged && isTyped) emitChange(update.state.doc.toString())
            if (update.selectionSet) emitCursor(update.state.doc.lineAt(update.state.selection.main.head).number)
          }),
        ],
      }),
    })
    viewRef.current = view
    // Degradê na borda direita quando uma linha passa da largura (só sem quebra de linha).
    const stopShadows = watchScrollShadows(hostRef.current!, view.scrollDOM, view.contentDOM)
    return () => {
      stopShadows()
      view.destroy()
      viewRef.current = null
    }
  }, [slots])

  useSlot(viewRef, slots.language, language, languageExtension)
  useSlot(viewRef, slots.tab, tab, tabExtension)
  useSlot(viewRef, slots.indent, indent, indentExtension)
  useSlot(viewRef, slots.wrap, wrap, wrapExtension)
  useSlot(viewRef, slots.minimap, minimap, optionalMinimap)
  useSlot(viewRef, slots.readOnly, readOnly, readOnlyExtension)
  useSlot(viewRef, slots.label, label, labelExtension)
  useSlot(viewRef, slots.placeholder, placeholder, placeholderExtension)

  useEffect(() => {
    const view = viewRef.current
    if (!view || view.state.doc.toString() === value) return
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value }, annotations: fromProp.of(true) })
  }, [value])

  useEffect(() => {
    if (marks) viewRef.current?.dispatch({ effects: setLineMarks.of(marks) })
  }, [marks])

  useImperativeHandle(ref, () => ({
    goToLine(line) {
      const view = viewRef.current
      if (!view || line > view.state.doc.lines) return
      const { from, to } = view.state.doc.line(line)
      view.dispatch({
        selection: { anchor: from, head: to },
        effects: EditorView.scrollIntoView(from, { y: 'center' }),
      })
      view.focus()
    },
    select(from, to) {
      const view = viewRef.current
      if (!view || to > view.state.doc.length) return
      view.dispatch({
        selection: { anchor: from, head: to },
        effects: EditorView.scrollIntoView(from, { y: 'center', x: 'center' }),
      })
    },
    openSearch() {
      if (viewRef.current) openSearch(viewRef.current)
    },
  }))

  return <div ref={hostRef} className={styles.editor} />
}

/** Mantém uma parte da configuração do editor igual à propriedade do componente. */
function useSlot<T>(viewRef: { current: EditorView | null }, slot: Compartment, value: T, build: (value: T) => Extension) {
  useEffect(() => {
    viewRef.current?.dispatch({ effects: slot.reconfigure(build(value)) })
  }, [viewRef, slot, value, build])
}

const indentExtension = (indent: string) => indentUnit.of(indent)
const wrapExtension = (wrap: boolean) => (wrap ? EditorView.lineWrapping : [])
const optionalMinimap = (enabled: boolean) => (enabled ? minimapExtension : [])
const readOnlyExtension = (readOnly: boolean) => EditorState.readOnly.of(readOnly)
const labelExtension = (label: string) => EditorView.contentAttributes.of({ 'aria-label': label })
