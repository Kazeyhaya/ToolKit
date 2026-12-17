import { plural, splitLines } from '../text'
import type { Issue } from '../types'
import { md5, sha1, sha256 } from './hashes'

/** Codifica e decodifica textos usados em integrações. */

export type Conversion = 'base64-decode' | 'base64-encode' | 'url-decode' | 'url-encode' | 'md5' | 'sha1' | 'sha256'

/** Arquivo que estava dentro do Base64 e não dá para mostrar como texto. */
export interface FoundFile {
  extension: string
  bytes: Uint8Array<ArrayBuffer>
}

export interface ConvertedText {
  text: string
  issues: Issue[]
  file?: FoundFile
}

const HASHES = { md5, sha1, sha256 }
const toBytes = (text: string) => new TextEncoder().encode(text)
const failure = (message: string): ConvertedText => ({ text: '', issues: [{ level: 'error', message }] })

export async function convertText(input: string, conversion: Conversion): Promise<ConvertedText> {
  if (!input) return { text: '', issues: [] }
  switch (conversion) {
    case 'base64-decode':
      return decodeBase64(input)
    case 'base64-encode':
      return { text: encodeBase64(toBytes(input)), issues: [] }
    case 'url-decode':
      return decodeUrl(input)
    case 'url-encode':
      return { text: splitLines(input).map(encodeUrl).join('\n'), issues: [] }
    default:
      return { text: HASHES[conversion](toBytes(input)), issues: checkLastLine(input) }
  }
}

/** A quebra no fim costuma vir junto ao copiar, e muda o resultado inteiro. */
const checkLastLine = (input: string): Issue[] =>
  /[\r\n]$/.test(input)
    ? [{ level: 'warning', message: 'O texto termina com uma linha vazia, e ela entra no cálculo. Apague-a se não fizer parte do valor.' }]
    : []

/* ---------- Base64 ---------- */

function encodeBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}

/** Primeiros bytes dos arquivos que costumam vir em Base64. */
const FILES: { label: string; extension: string; start: number[] }[] = [
  { label: 'um PDF', extension: 'pdf', start: [0x25, 0x50, 0x44, 0x46] },
  { label: 'uma imagem PNG', extension: 'png', start: [0x89, 0x50, 0x4e, 0x47] },
  { label: 'uma imagem JPG', extension: 'jpg', start: [0xff, 0xd8, 0xff] },
  { label: 'um ZIP ou uma planilha do Excel', extension: 'zip', start: [0x50, 0x4b, 0x03, 0x04] },
]
const GZIP = [0x1f, 0x8b]
const startsWith = (bytes: Uint8Array, start: number[]) => start.every((byte, i) => bytes[i] === byte)

async function decodeBase64(input: string): Promise<ConvertedText> {
  // Aceita "data:...;base64,", quebras de linha e a variação usada em endereços.
  const code = input
    .replace(/^\s*data:[^,]*,/, '')
    .replace(/\s+/g, '')
    .replaceAll('-', '+')
    .replaceAll('_', '/')
    .replace(/=+$/, '')
  const strange = /[^A-Za-z0-9+/]/u.exec(code)
  if (strange) return failure(`Isto não é Base64: "${strange[0]}" não faz parte dele.`)
  if (code.length % 4 === 1) return failure('O Base64 está incompleto. Confira se copiou até o fim.')

  let bytes = Uint8Array.from(atob(code), (char) => char.charCodeAt(0))
  const issues: Issue[] = []
  if (startsWith(bytes, GZIP)) {
    try {
      bytes = await gunzip(bytes)
    } catch {
      return failure('O conteúdo compactado (GZip) está incompleto. Confira se copiou até o fim.')
    }
    issues.push({ level: 'info', message: 'O conteúdo estava compactado (GZip), como o docZip da SEFAZ, e já foi aberto.' })
  }

  const file = FILES.find(({ start }) => startsWith(bytes, start))
  if (file) {
    issues.push({ level: 'info', message: `O conteúdo é ${file.label}. Use "Baixar arquivo" para abrir.` })
    return { text: '', issues, file: { extension: file.extension, bytes } }
  }
  const { text, isUtf8 } = readBytes(bytes)
  if (hasControlCharacter(text)) {
    issues.push({ level: 'warning', message: 'O conteúdo não é um texto. Use "Baixar arquivo" para guardar como veio.' })
    return { text: '', issues, file: { extension: 'bin', bytes } }
  }
  if (!isUtf8) {
    issues.push({ level: 'info', message: 'O texto não está em UTF-8. Li os acentos como Windows-1252.' })
  }
  issues.unshift({ level: 'success', message: `Decodificado: ${plural(bytes.length, 'byte', 'bytes')}.` })
  return { text, issues }
}

/** Códigos que não aparecem em textos, fora tabulação e quebras de linha. */
const hasControlCharacter = (text: string) =>
  [...text].some((char) => char.charCodeAt(0) < 32 && !'\t\n\r'.includes(char))

function readBytes(bytes: Uint8Array): { text: string; isUtf8: boolean } {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), isUtf8: true }
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), isUtf8: false }
  }
}

async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/* ---------- URL ---------- */

/** Metade de um emoji cortado faria a função do navegador falhar. */
const encodeUrl = (line: string) => encodeURIComponent(line.replace(/\p{Surrogate}/gu, '�'))

function decodeUrl(input: string): ConvertedText {
  const broken: number[] = []
  const lines = splitLines(input).map((line, index) => {
    try {
      return decodeURIComponent(line.replaceAll('+', ' '))
    } catch {
      broken.push(index + 1)
      return line
    }
  })
  const issues: Issue[] = []
  if (broken.length) {
    issues.push({ level: 'error', message: 'Há um % sem o código certo depois dele. Deixei como estava', lines: broken })
  }
  if (input.includes('+')) issues.push({ level: 'info', message: 'O sinal + virou espaço, como em formulários.' })
  return { text: lines.join('\n'), issues }
}
