import type { ExcelSettings, Settings } from '../../core/settings'
import type { ColumnsState, CompareTab } from '../../hooks/useUtilityTools'
import type { EditorToolProps } from '../editor/editorTool'
import { ToolTabs } from '../layout/ToolTabs'
import { ColumnComparison } from './ColumnComparison'
import type { ListPair } from './ComparePanels'
import styles from './CompareTool.module.css'
import { ListComparison } from './ListComparison'

const PANEL_ID = 'comparar'

const TABS: { value: CompareTab; label: string }[] = [
  { value: 'lists', label: 'Duas listas' },
  { value: 'columns', label: 'Colunas da planilha' },
]

interface CompareToolProps extends EditorToolProps {
  settings: Settings
  lists: ListPair
  onListsChange: (changes: Partial<ListPair>) => void
  columns: ColumnsState
  onColumnsChange: (changes: Partial<ColumnsState>) => void
  onExcelChange: (changes: Partial<ExcelSettings>) => void
}

/** Ferramenta "Comparar listas": duas listas, ou duas colunas da mesma planilha. */
export function CompareTool({
  settings,
  lists,
  onListsChange,
  columns,
  onColumnsChange,
  onExcelChange,
  outputView,
  onOutputViewChange,
  ...panels
}: CompareToolProps) {
  return (
    <>
      <ToolTabs
        label="Tipos de comparação"
        options={TABS}
        value={columns.tab}
        panelId={PANEL_ID}
        onChange={(tab) => onColumnsChange({ tab })}
      />
      <div
        id={PANEL_ID}
        className={styles.content}
        role="tabpanel"
        aria-label={TABS.find(({ value }) => value === columns.tab)?.label}
      >
        {columns.tab === 'lists' ? (
          <ListComparison settings={settings} lists={lists} onChange={onListsChange} {...panels} />
        ) : (
          <ColumnComparison
            state={columns}
            onChange={onColumnsChange}
            excel={settings.excel}
            onExcelChange={onExcelChange}
            outputView={outputView}
            onOutputViewChange={onOutputViewChange}
            {...panels}
          />
        )}
      </div>
    </>
  )
}
