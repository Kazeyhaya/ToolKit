/** Funções do Excel que o conversor escreve ou calcula: nome em inglês e em português. */

const PORTUGUESE = {
  SUBSTITUTE: 'SUBSTITUIR',
  TEXT: 'TEXTO',
  VALUE: 'VALOR',
  TRIM: 'ARRUMAR',
  CLEAN: 'TIRAR',
  UPPER: 'MAIÚSCULA',
  LOWER: 'MINÚSCULA',
  LEFT: 'ESQUERDA',
  RIGHT: 'DIREITA',
  MID: 'EXT.TEXTO',
  LEN: 'NÚM.CARACT',
  CONCATENATE: 'CONCATENAR',
  CONCAT: 'CONCAT',
  CHAR: 'CARACT',
  REPT: 'REPT',
  TEXTJOIN: 'UNIRTEXTO',
  INDEX: 'ÍNDICE',
  ROW: 'LIN',
  SUMPRODUCT: 'SOMARPRODUTO',
  IF: 'SE',
  IFERROR: 'SEERRO',
  AND: 'E',
  OR: 'OU',
  NOT: 'NÃO',
  ISBLANK: 'ÉCÉL.VAZIA',
  YEAR: 'ANO',
  MONTH: 'MÊS',
  DAY: 'DIA',
  ROUND: 'ARRED',
  INT: 'INT',
  ABS: 'ABS',
} as const

export type ExcelFunction = keyof typeof PORTUGUESE
export type ExcelLanguage = 'en' | 'pt'

export const functionName = (name: ExcelFunction, language: ExcelLanguage): string =>
  language === 'pt' ? PORTUGUESE[name] : name

const withoutAccents = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '')

const BY_NAME = new Map<string, ExcelFunction>(
  (Object.keys(PORTUGUESE) as ExcelFunction[]).flatMap((name) => [
    [name, name],
    [withoutAccents(PORTUGUESE[name]), name],
  ]),
)

/** Reconhece a função nos dois idiomas. undefined quando o conversor não a conhece. */
export const findFunction = (name: string): ExcelFunction | undefined =>
  BY_NAME.get(withoutAccents(name.toUpperCase()).replace(/^_XLFN\./, ''))
