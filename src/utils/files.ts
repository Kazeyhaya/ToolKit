/** Lê um arquivo de texto. CSV salvo pelo Excel costuma vir em Windows-1252, não em UTF-8. */
export async function readTextFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Sem a marca de UTF-8 no começo, o Excel abre o CSV com os acentos trocados. */
export function downloadText(text: string, fileName: string): void {
  const isCsv = fileName.endsWith('.csv')
  download(new Blob([isCsv ? '\uFEFF' : '', text], { type: `text/${isCsv ? 'csv' : 'plain'};charset=utf-8` }), fileName)
}

export const downloadBytes = (bytes: Uint8Array<ArrayBuffer>, fileName: string) => download(new Blob([bytes]), fileName)

/** "clientes.csv" vira "clientes". */
export const withoutExtension = (fileName: string) => fileName.replace(/\.[^.]*$/, '')

export function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
