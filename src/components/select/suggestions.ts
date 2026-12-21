import { createContext } from 'react'

/** Id da lista de colunas do banco, quando o ToolKit está no servidor da empresa. */
export const ColumnSuggestions = createContext<string | undefined>(undefined)
