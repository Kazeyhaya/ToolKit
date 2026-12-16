import type { Settings, ValueType } from './settings'
import { EXAMPLE_XML } from './xml/example'

export interface InputGuide {
  title: string
  description: string
  /** Inserido pelo botão "Usar exemplo". */
  example: string
  /** Texto de fundo da área vazia, quando difere do exemplo. */
  placeholder?: string
}

/** Textos das duas listas de "Comparar listas". */
export const COMPARE_GUIDES: Record<'a' | 'b', InputGuide> = {
  a: {
    title: 'Lista A',
    description: 'Cole os códigos da primeira lista.',
    example: 'CodProd\n389\n378\n157\n807',
  },
  b: {
    title: 'Lista B',
    description: 'Cole os códigos da segunda lista.',
    example: 'CodProd\n00378\n157\n13941',
  },
}

/** Textos do formatador de chaves, no "NF-e Toolkit". */
export const KEY_LIST_GUIDE: InputGuide = {
  title: 'Chaves coladas',
  description: 'Cole de qualquer lugar, uma ou várias, com espaços, pontos, texto em volta ou quebras de linha.',
  example:
    'Chave de acesso: 3526 1211 2223 3300 0181 5500 1000 0012 3414 8151 6234\n' +
    '35-2612-11.222.333/0001-81-55-001-000.000.777-1-48151623-4\n' +
    '3526121122233300018155001000001234\n1481516234\n' +
    '3526 1211 2223 3300 0181 5500 1000 0012 3414 8151 623',
  placeholder: 'Chave de acesso: 3526 1211 2223 3300 0181\n5500 1000 0012 3414 8151 6234',
}

/** Textos da área de entrada conforme o modo e a origem dos dados. */
export function getInputGuide({ mode, update }: Settings): InputGuide {
  if (mode === 'in') {
    return {
      title: 'Códigos colados',
      description:
        'Cole só os códigos, um por linha ou separados por vírgula. O nome da coluna na primeira linha é opcional.',
      example: 'CodProd\n389\n378\n157\n389',
      placeholder: 'CodProd   ← nome da coluna (opcional)\n389\n378\n157',
    }
  }
  if (mode === 'format') {
    return {
      title: 'SQL original',
      description: 'Cole um SQL bagunçado. Só mudam espaços, quebras de linha e maiúsculas.',
      example: UGLY_SQL,
    }
  }
  if (mode === 'excel') {
    return {
      title: 'SQL ou fórmula',
      description: 'Cole o comando de uma linha para virar fórmula, ou uma fórmula, que começa com =, para virar SQL.',
      example: EXCEL_EXAMPLE,
      placeholder: "UPDATE a_tabncm SET c_seqtrib = '...' WHERE c_codigo = '...'\n\nou\n\n=\"UPDATE a_tabncm SET ...\"&A2&\"...\"",
    }
  }
  if (mode === 'xml') {
    return {
      title: 'XML original',
      description: 'Cole ou abra o XML de uma NF-e, de uma NFC-e ou de um lote. Ele não sai do seu computador.',
      example: EXAMPLE_XML,
      placeholder: '<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">...',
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
    description: `Cole do Excel o código (coluna ${update.keyColumn}) e o novo valor (coluna ${update.valueColumn}). Cada linha vira um UPDATE.`,
    example: buildColumnExample(update.keyColumn, update.valueColumn, EXAMPLE_VALUES[update.valueType]),
  }
}

const EXCEL_EXAMPLE = `UPDATE a_tabncm SET c_seqtrib = (
  SELECT c_seq FROM a_trib_rt WHERE c_ibs_cst = '200' AND c_ibs_classtrib = '200032'
) WHERE c_codigo = '30049099';`

const UGLY_SQL = `select p.c_codigo,p.c_descr, sum(v.n_qtde) as total,case when p.c_status='A' then 'Ativo' else 'Inativo' end situacao
from a_produt p inner join a_venda v on v.c_codprod=p.c_codigo
where v.d_data>='2026-01-01' and (p.c_marca='001' or p.c_marca='002') group by p.c_codigo,p.c_descr,p.c_status having sum(v.n_qtde)>10 order by total desc;
update a_produt set c_status='I' where c_codigo in ('00389','00378');`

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
