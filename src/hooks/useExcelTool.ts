import { useState } from 'react'
import type { CellValues } from '../core/excel/evaluate'
import type { ValueChoice, ValueChoices } from '../core/excel/toFormula'

/** Estado de "SQL e Excel". Fica só na memória, como os outros dados colados. */
export function useExcelTool() {
  const [input, setInput] = useState('')
  const [choices, setChoices] = useState<ValueChoices>({})
  const [cells, setCells] = useState<CellValues>({})
  return {
    input,
    choices,
    cells,
    onChange: setInput,
    onChoose: (id: string, changes: ValueChoice) =>
      setChoices((current) => ({ ...current, [id]: { ...current[id], ...changes } })),
    onFillCell: (name: string, value: string) => setCells((current) => ({ ...current, [name]: value })),
  }
}
