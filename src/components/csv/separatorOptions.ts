import type { Separator } from '../../core/table'
import type { SelectOption } from '../ui/SelectField'

/** Separadores de CSV, também usados em "Formatar JSON". */
export const SEPARATOR_OPTIONS: SelectOption<Separator>[] = [
  { value: 'semicolon', label: 'Ponto e vírgula (;)' },
  { value: 'comma', label: 'Vírgula (,)' },
  { value: 'tab', label: 'Tab' },
  { value: 'pipe', label: 'Barra vertical (|)' },
]
