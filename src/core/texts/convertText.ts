import { plural, splitLines } from '../text'
import type { Issue } from '../types'
import { md5, sha1, sha256 } from './hashes'

/** Codifica e decodifica textos usados em integrações. */

export type Conversion = 'base64-decode' | 'base64-encode' | 'url-decode' | 'url-encode' | 'md5' | 'sha1' | 'sha256' | 'hash-check'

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

export async function convertText(input: string, conversion: Conversion, hash = ''): Promise<ConvertedText> {
  if (conversion === 'hash-check') return checkHash(input, hash)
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
    ? [
        {
          level: 'warning',
          message: 'O texto termina com uma linha vazia, e ela entra no cálculo. Apague-a se não fizer parte do valor.',
        },
      ]
    : []

/* ---------- Conferir hash ---------- */

/** Nome e comprimento em caracteres de cada hash, para reconhecê-lo e compará-lo. */
const HASH_KINDS = [
  { key: 'md5', label: 'MD5', length: 32 },
  { key: 'sha1', label: 'SHA-1', length: 40 },
  { key: 'sha256', label: 'SHA-256', length: 64 },
] as const

/**
 * Hash é via de mão única, então não há como "abrir" um. O que dá para fazer é conferir:
 * calcular o hash do texto colado e ver se bate com o hash informado.
 */
function checkHash(input: string, hash: string): ConvertedText {
  if (!input) return { text: '', issues: [] }
  const bytes = toBytes(input)
  const computed = HASH_KINDS.map((kind) => ({ ...kind, value: HASHES[kind.key](bytes) }))
  const width = Math.max(...computed.map(({ label }) => label.length))
  const text = computed.map(({ label, value }) => `${label.padEnd(width)}  ${value}`).join('\n')

  const issues: Issue[] = []
  const target = hash.trim().replace(/\s+/g, '').toLowerCase()
  if (!target) {
    issues.push({
      level: 'info',
      message: 'Cole ao lado o hash que quer conferir. Acima estão o MD5, o SHA-1 e o SHA-256 deste texto.',
    })
    return { text, issues: [...issues, ...checkLastLine(input)] }
  }
  const kind = HASH_KINDS.find(({ length }) => length === target.length)
  if (!kind) {
    issues.push({ level: 'error', message: 'Isto não parece um hash: MD5 tem 32 caracteres, SHA-1 tem 40 e SHA-256 tem 64.' })
  } else if (!/^[0-9a-f]+$/.test(target)) {
    issues.push({ level: 'error', message: 'O hash tem caracteres que não são hexadecimais (só 0-9 e a-f).' })
  } else {
    const matches = computed.find(({ key }) => key === kind.key)!.value === target
    issues.push(
      matches
        ? { level: 'success', message: `Bate: este texto gera esse hash ${kind.label}.` }
        : {
            level: 'warning',
            message: `Não bate: este texto não gera esse hash ${kind.label}. Confira o texto, inclusive espaços e a linha do fim.`,
          },
    )
  }
  return { text, issues: [...issues, ...checkLastLine(input)] }
}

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
const hasControlCharacter = (text: string) => [...text].some((char) => char.charCodeAt(0) < 32 && !'\t\n\r'.includes(char))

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
