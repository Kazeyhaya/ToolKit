import { EditorSelection } from '@codemirror/state'
import { EditorView, lineNumbers } from '@codemirror/view'

/** Numeração que também seleciona: clique pega a linha, arraste ou Shift pega várias. */
export const selectableLineNumbers = lineNumbers({
  domEventHandlers: {
    mousedown(view, block, event) {
      const mouse = event as MouseEvent
      if (mouse.button !== 0) return false
      const first = mouse.shiftKey ? view.state.selection.main.anchor : block.from
      selectLines(view, first, block.from)
      view.focus()

      const drag = (move: MouseEvent) => {
        const target = view.lineBlockAtHeight(move.clientY - view.documentTop)
        selectLines(view, first, target.from)
      }
      const stop = () => {
        window.removeEventListener('mousemove', drag)
        window.removeEventListener('mouseup', stop)
      }
      window.addEventListener('mousemove', drag)
      window.addEventListener('mouseup', stop)
      event.preventDefault()
      return true
    },
  },
})

/** Seleciona linhas inteiras entre as duas posições, em qualquer sentido. */
function selectLines(view: EditorView, from: number, to: number) {
  const { doc } = view.state
  const top = doc.lineAt(Math.min(from, to))
  const bottom = doc.lineAt(Math.max(from, to))
  const end = Math.min(bottom.to + 1, doc.length)
  const range = to < from ? EditorSelection.range(end, top.from) : EditorSelection.range(top.from, end)
  view.dispatch({ selection: EditorSelection.single(range.anchor, range.head) })
}
