/** Quando dois valores da planilha são o mesmo, apesar da forma como foram escritos. */

/** Tira os espaços das pontas e o apóstrofo que marca texto no Excel. */
export const cleanCell = (text: string) => text.replace(/\s+/g, ' ').replaceAll("'", '').trim()

/** 0201.30.00. Em outro formato, o ponto pode ser de um decimal: 1.5 não é 15. */
export const isDottedNcm = (text: string) => /^\d{4}\.\d{2}\.\d{2}$/.test(text)

/** @param loose Ignora os zeros à esquerda, que o Excel apaga, e os pontos do NCM. */
export function normalize(text: string, loose: boolean): string {
  const upper = text.toUpperCase()
  if (!loose) return upper
  const code = isDottedNcm(upper) ? upper.replaceAll('.', '') : upper
  return /^\d+$/.test(code) ? code.replace(/^0+(?=\d)/, '') : code
}
