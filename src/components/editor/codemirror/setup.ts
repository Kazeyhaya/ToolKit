import {
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  indentMore,
  insertTab,
} from '@codemirror/commands'
import { gotoLine, highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search'
import { EditorState, type Extension } from '@codemirror/state'
import {
  crosshairCursor,
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  rectangularSelection,
  type KeyBinding,
} from '@codemirror/view'
import { showMinimap } from '@replit/codemirror-minimap'
import { lineMarks } from './lineMarks'
import { selectableLineNumbers } from './lineNumbers'
import { editorTheme } from './theme'

/** O que a tecla Tab faz. "focus" mantém o padrão da página: ir para o próximo controle. */
export type TabBehavior = 'indent' | 'insert' | 'focus'

const TAB_KEYS: Record<TabBehavior, KeyBinding[]> = {
  indent: [{ key: 'Tab', run: indentMore, shift: indentLess }],
  insert: [{ key: 'Tab', run: insertTab, shift: indentLess }],
  focus: [],
}

export const tabExtension = (behavior: TabBehavior): Extension => keymap.of(TAB_KEYS[behavior])

/** Abre o painel de busca; com `replace`, já no campo "Substituir por". */
export function openSearch(view: EditorView, replace = false): boolean {
  openSearchPanel(view)
  if (replace && !view.state.readOnly) {
    const { main } = view.state.selection
    // Com um termo já selecionado, só falta dizer pelo que trocar.
    if (!main.empty) view.dom.querySelector<HTMLInputElement>('.cm-search [name=replace]')?.select()
  }
  return true
}

const PHRASES = {
  Find: 'Localizar',
  Replace: 'Substituir por',
  next: 'Próxima',
  previous: 'Anterior',
  all: 'Selecionar todas',
  'match case': 'Maiúsculas e minúsculas',
  regexp: 'Expressão regular',
  'by word': 'Palavra inteira',
  replace: 'Substituir',
  'replace all': 'Substituir todas',
  close: 'Fechar',
  'current match': 'ocorrência atual',
  'on line': 'na linha',
  'replaced match on line $': 'ocorrência substituída na linha $',
  'replaced $ matches': '$ ocorrências substituídas',
  'Go to line': 'Ir para a linha',
  go: 'Ir',
  'Fold line': 'Recolher',
  'Unfold line': 'Abrir',
  'folded code': 'trecho recolhido',
  unfold: 'abrir',
}

export const baseExtensions: Extension = [
  selectableLineNumbers,
  highlightActiveLineGutter(),
  highlightActiveLine(),
  history(),
  drawSelection(),
  EditorState.allowMultipleSelections.of(true),
  rectangularSelection(),
  crosshairCursor(),
  highlightSelectionMatches(),
  search({ top: true }),
  EditorState.phrases.of(PHRASES),
  lineMarks,
  editorTheme,
  keymap.of([
    // Ctrl+Enter copia o SQL (OutputPanel), então o editor não pode inserir uma linha.
    { key: 'Mod-Enter', run: () => true },
    { key: 'Mod-h', mac: 'Mod-Alt-f', run: (view) => openSearch(view, true) },
    { key: 'Alt-g', run: gotoLine },
    ...searchKeymap,
    ...historyKeymap,
    ...defaultKeymap,
  ]),
]

export const minimapExtension: Extension = showMinimap.of({
  create: () => ({ dom: document.createElement('div') }),
  displayText: 'blocks',
  showOverlay: 'always',
})
