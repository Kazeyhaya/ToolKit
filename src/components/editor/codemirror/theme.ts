import { EditorView } from '@codemirror/view'

/** Aparência dos editores. As cores vêm de styles/tokens.css e seguem o tema da página. */
export const editorTheme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--field)', color: 'var(--ink)', fontSize: '13.5px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.6', fontVariantLigatures: 'none' },
  '.cm-content': { padding: '8px 0', caretColor: 'var(--ink)' },
  '.cm-line': { padding: '0 14px 0 10px' },
  '.cm-placeholder': { color: 'var(--muted)', whiteSpace: 'pre-wrap' },
  '.cm-cursor, .cm-dropCursor': { borderLeft: '2px solid var(--ink)' },

  '.cm-gutters': {
    border: 'none',
    borderRight: '1px solid var(--line)',
    backgroundColor: 'var(--side)',
    color: 'var(--muted)',
    cursor: 'default',
    userSelect: 'none',
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '40px', padding: '0 10px 0 8px' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent' },
  '&.cm-focused .cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--hover) 45%, transparent)' },
  '&.cm-focused .cm-activeLineGutter': { backgroundColor: 'var(--hover)', color: 'var(--ink)' },

  '.cm-line.cm-invalidLine, .cm-gutterElement.cm-invalidLine': { backgroundColor: 'var(--danger-soft)' },
  '.cm-gutterElement.cm-invalidLine': { color: 'var(--danger)', fontWeight: '700' },
  '.cm-line.cm-warningLine, .cm-gutterElement.cm-warningLine': { backgroundColor: 'var(--warning-soft)' },
  '.cm-gutterElement.cm-warningLine': { color: 'var(--warning)' },

  '.cm-selectionLayer .cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground':
    { background: 'color-mix(in srgb, var(--accent) 28%, transparent)' },
  // Com "inherit", o Chrome usa a cor de seleção do sistema: texto branco sobre fundo claro.
  '.cm-content ::selection': { color: 'currentcolor' },
  '.cm-selectionMatch': { backgroundColor: 'color-mix(in srgb, var(--accent) 16%, transparent)' },
  '.cm-searchMatch': {
    backgroundColor: 'color-mix(in srgb, var(--accent) 22%, transparent)',
    outline: '1px solid var(--accent)',
  },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--accent)' },
  '.cm-searchMatch.cm-searchMatch-selected span': { color: 'var(--accent-ink)' },

  '.cm-panels': { backgroundColor: 'var(--side)', color: 'var(--ink)', fontFamily: 'var(--sans)' },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--line)' },
  // Caixa "Ir para a linha".
  '.cm-panel.cm-dialog': { padding: '8px 40px 8px 10px' },
  '.cm-panel.cm-dialog label': { marginRight: '6px', fontSize: '13px' },
  '.cm-panel.cm-search': {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 40px 8px 10px',
    fontSize: '13px',
  },
  // A quebra que a biblioteca põe entre "localizar" e "substituir" vira uma linha nova.
  '.cm-panel.cm-search br': { content: '""', flexBasis: '100%', height: '0' },
  '.cm-panel.cm-search .cm-textfield, .cm-panel.cm-dialog .cm-textfield': {
    flex: '1 1 150px',
    maxWidth: '260px',
    minHeight: '30px',
    margin: '0',
    padding: '3px 8px',
    border: '1px solid var(--line-strong)',
    borderRadius: 'var(--radius)',
    backgroundColor: 'var(--field)',
    fontSize: '13px',
  },
  '.cm-panel.cm-search .cm-button, .cm-panel.cm-dialog .cm-button': {
    minHeight: '30px',
    margin: '0',
    padding: '3px 10px',
    border: '1px solid var(--line)',
    borderRadius: 'var(--radius)',
    background: 'var(--field)',
    color: 'var(--ink)',
    fontSize: '13px',
    cursor: 'pointer',
  },
  '.cm-panel.cm-search .cm-button:hover, .cm-panel.cm-dialog .cm-button:hover': { background: 'var(--hover)' },
  '.cm-panel.cm-search label': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    margin: '0',
    fontSize: '12.5px',
    whiteSpace: 'nowrap',
  },
  '.cm-panel.cm-search input[type=checkbox]': { margin: '0', accentColor: 'var(--check)' },
  '.cm-panel.cm-search [name=close], .cm-panel.cm-dialog .cm-dialog-close': {
    top: '8px',
    right: '8px',
    width: '28px',
    height: '28px',
    borderRadius: 'var(--radius)',
    color: 'var(--ink)',
    fontSize: '18px',
    cursor: 'pointer',
  },
  '.cm-panel.cm-search [name=close]:hover, .cm-panel.cm-dialog .cm-dialog-close:hover': { backgroundColor: 'var(--hover)' },

  // Setas que recolhem os grupos do XML.
  '.cm-foldGutter .cm-gutterElement': { width: '18px', textAlign: 'center', cursor: 'pointer' },
  '.cm-foldGutter .cm-gutterElement:hover': { color: 'var(--ink)' },
  '.cm-foldPlaceholder': {
    padding: '0 6px',
    border: '1px solid var(--line-strong)',
    borderRadius: 'var(--radius-small)',
    backgroundColor: 'var(--side)',
    color: 'var(--muted)',
  },

  '.cm-minimap-gutter': { borderLeft: '1px solid var(--line)', backgroundColor: 'var(--field)' },
})
