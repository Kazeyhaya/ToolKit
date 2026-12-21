import type { TextState, TextTab } from '../../hooks/useUtilityTools'
import type { EditorToolProps } from '../editor/editorTool'
import { ToolTabs } from '../layout/ToolTabs'
import { TextCleaner } from './TextCleaner'
import { TextConverter } from './TextConverter'
import styles from './TextTool.module.css'

const PANEL_ID = 'textos'

const TABS: { value: TextTab; label: string }[] = [
  { value: 'clean', label: 'Limpar texto' },
  { value: 'convert', label: 'Codificar e decodificar' },
]

interface TextToolProps extends EditorToolProps {
  state: TextState
  onChange: (changes: Partial<TextState>) => void
}

/** Ferramenta "Textos e códigos": limpeza de textos, Base64, URL e hashes. */
export function TextTool({ state, onChange, ...panels }: TextToolProps) {
  return (
    <>
      <ToolTabs
        label="Ferramentas de texto"
        options={TABS}
        value={state.tab}
        panelId={PANEL_ID}
        onChange={(tab) => onChange({ tab })}
      />
      <div id={PANEL_ID} className={styles.content} role="tabpanel" aria-label={TABS.find(({ value }) => value === state.tab)?.label}>
        {state.tab === 'clean' ? (
          <TextCleaner
            text={state.text}
            options={state.clean}
            onTextChange={(text) => onChange({ text })}
            onOptionsChange={(changes) => onChange({ clean: { ...state.clean, ...changes } })}
            {...panels}
          />
        ) : (
          <TextConverter
            text={state.code}
            conversion={state.conversion}
            hash={state.hash}
            onTextChange={(code) => onChange({ code })}
            onConversionChange={(conversion) => onChange({ conversion })}
            onHashChange={(hash) => onChange({ hash })}
            {...panels}
          />
        )}
      </div>
    </>
  )
}
