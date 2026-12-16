import { useDeferredValue, useMemo, useRef, useState } from 'react'
import styles from './App.module.css'
import { InputPanel } from './components/editor/InputPanel'
import { OutputPanel } from './components/editor/OutputPanel'
import { selectLine } from './components/editor/selectLine'
import { Header } from './components/layout/Header'
import { SettingsPanel } from './components/settings/SettingsPanel'
import { ResultSummary } from './components/summary/ResultSummary'
import { generateSql } from './core/generate'
import { getInputGuide } from './core/modes'
import { useSettings } from './hooks/useSettings'

export default function App() {
  const { settings, setMode, updateSection, resetSettings } = useSettings()
  const [input, setInput] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Com listas grandes, a digitação continua fluida enquanto o SQL é recalculado.
  const deferredInput = useDeferredValue(input)
  const result = useMemo(() => generateSql(deferredInput, settings), [deferredInput, settings])

  const goToLine = (line: number) => {
    if (inputRef.current) selectLine(inputRef.current, line)
  }

  return (
    <div className={styles.app}>
      <Header mode={settings.mode} onModeChange={setMode} />
      <main className={styles.main}>
        <div className={styles.workspace}>
          <div className={styles.editors}>
            <InputPanel
              guide={getInputGuide(settings)}
              value={input}
              onChange={setInput}
              areaRef={inputRef}
            />
            <OutputPanel
              sql={result.sql}
              fileName={settings.mode === 'in' ? 'lista-in.sql' : 'updates.sql'}
            />
          </div>
          <ResultSummary stats={result.stats} issues={result.issues} onSelectLine={goToLine} />
        </div>
        <SettingsPanel settings={settings} onChange={updateSection} onReset={resetSettings} />
      </main>
    </div>
  )
}
