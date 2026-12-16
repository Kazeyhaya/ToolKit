import type { Settings, ValueType } from './settings'
import type { Mode } from './types'

export const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: 'in', label: 'Lista para IN' },
  { value: 'update', label: 'UPDATE por código' },
]

export interface InputGuide {
  title: string
  description: string
  example: string
}

/** Textos da área de entrada conforme o modo e a origem dos dados. */
export function getInputGuide({ mode, update }: Settings): InputGuide {
  if (mode === 'in') {
    return {
      title: 'Códigos colados',
      description: 'Um por linha ou separados por vírgula. O cabeçalho da coluna é reconhecido.',
      example: 'CodProd\n389\n378\n157\n389',
    }
  }
  if (update.source === 'ncm') {
    return {
      title: 'Código e NCM colados',
      description: 'Duas colunas do Excel, em qualquer ordem. Cada linha vira um UPDATE.',
      example: '807\t2106.90.90\n13941\t8536.50.90\n12796\t3004.90.24',
    }
  }
  return {
    title: 'Código e valor colados',
    description: `Código na coluna ${update.keyColumn} e novo valor na coluna ${update.valueColumn}.`,
    example: buildColumnExample(update.keyColumn, update.valueColumn, EXAMPLE_VALUES[update.valueType]),
  }
}

const EXAMPLE_CODES = ['807', '13941', '12796']
const EXAMPLE_VALUES: Record<ValueType, string[]> = {
  text: ['Parafuso sextavado', 'Disjuntor 20A', "Copo d'água"],
  number: ['19,90', '1.250,00', '7,5'],
  date: ['31/12/2025', '15/01/2026', '28/02/2026'],
}

function buildColumnExample(keyColumn: number, valueColumn: number, values: string[]): string {
  return EXAMPLE_CODES.map((code, row) => {
    const cells = new Array<string>(Math.max(keyColumn, valueColumn)).fill('-')
    cells[keyColumn - 1] = code
    cells[valueColumn - 1] = values[row]
    return cells.join('\t')
  }).join('\n')
}
