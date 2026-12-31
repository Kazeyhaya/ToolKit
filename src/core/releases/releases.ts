import { detectSeparator, parseCsv } from '../csv/parseCsv'
import { toIso } from '../dates/dates'
import { SEPARATORS } from '../table'

/** Lê a lista de versões dos sistemas, mantida em uma planilha. */

export interface Release {
  name: string
  /** Vazia quando a planilha não informa. */
  version: string
  /** AAAA-MM-DD. Vazia quando a planilha não informa ou a data não existe. */
  date: string
  /** Endereço para baixar. Vazio quando não há. */
  link: string
  /** A planilha tem um link que o navegador não abre ou que não é seguro. */
  hasBadLink: boolean
  /** Endereço que muda por cliente, como https://*cliente*.empresa.com.br: aparece como texto. */
  address: string
}

/** A planilha respondeu, mas não tem uma lista de versões. */
export class ReleasesError extends Error {}

const simplify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()

/** Colunas achadas pelo nome, em qualquer ordem. */
const COLUMNS = {
  name: /^(sistema|nome|programa)/,
  version: /^versao/,
  date: /^(atualiza|data)/,
  link: /^(link|download|baixar|url)/,
}

export function readReleases(csv: string): Release[] {
  if (/^\s*</.test(csv)) {
    throw new ReleasesError('O endereço abriu uma página, e não a planilha. Confira se ela está publicada na web em formato CSV.')
  }
  const { rows } = parseCsv(csv.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, ''), SEPARATORS[detectSeparator(csv) ?? 'comma'].char)
  const header = rows[0]?.cells.map(simplify) ?? []
  const find = (pattern: RegExp) => header.findIndex((title) => pattern.test(title))
  const columns = { name: find(COLUMNS.name), version: find(COLUMNS.version), date: find(COLUMNS.date), link: find(COLUMNS.link) }
  if (columns.name < 0 || columns.version < 0) {
    throw new ReleasesError('A primeira linha da planilha precisa ter as colunas Sistema e Versão.')
  }

  return rows.slice(1).flatMap(({ cells }) => {
    const read = (index: number) => (cells[index] ?? '').trim()
    const name = read(columns.name)
    if (!name) return []
    const written = read(columns.link)
    const address = written.includes('*') ? written : ''
    const link = address ? '' : safeLink(written)
    const hasBadLink = Boolean(written) && !link && !address
    return { name, version: read(columns.version), date: readDate(read(columns.date)), link, hasBadLink, address }
  })
}

/** Só endereços da web e sem senha: a planilha é pública, e um link "javascript:" rodaria no site. */
function safeLink(text: string): string {
  const url = URL.canParse(text) ? new URL(text) : null
  const isWeb = url?.protocol === 'https:' || url?.protocol === 'http:'
  return url && isWeb && !url.username && !url.password ? url.href : ''
}

/** Instalador ou arquivo para baixar, e não um sistema que abre no navegador. */
export function isDownload(link: string): boolean {
  const { hostname, pathname } = new URL(link)
  return /(^|\.)(mega\.nz|drive\.google\.com|dropbox\.com)$/.test(hostname) || /\.(exe|msi|zip|rar|7z|apk)$/i.test(pathname)
}

/**
 * O link de compartilhar da planilha ("Qualquer pessoa com o link") vira o endereço do CSV.
 * O link de "Publicar na web" já é o CSV e fica como está.
 */
export function sheetCsvUrl(link: string): string {
  const id = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/.exec(link.trim())?.[1]
  if (!id || id === 'e') return link.trim()
  const gid = /[#&?]gid=(\d+)/.exec(link)?.[1]
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ''}`
}

/**
 * O endereço para abrir a planilha no navegador, a partir do mesmo link configurado.
 * O link de "Publicar na web" (/d/e/TOKEN/pub) vira a página publicada; o de compartilhar
 * (/d/ID), a planilha em si. Vazio quando o link não é de uma planilha do Google.
 */
export function sheetViewUrl(link: string): string {
  const text = link.trim()
  const gid = /[#&?]gid=(\d+)/.exec(text)?.[1]
  const anchor = gid ? `#gid=${gid}` : ''
  const published = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/([\w-]+)/.exec(text)?.[1]
  if (published) return `https://docs.google.com/spreadsheets/d/e/${published}/pubhtml${anchor}`
  const id = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/.exec(text)?.[1]
  if (id && id !== 'e') return `https://docs.google.com/spreadsheets/d/${id}/edit${anchor}`
  return ''
}

/** 03/11/2026 ou 2026-11-03. */
function readDate(text: string): string {
  const brazilian = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text)
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  const [year, month, day] = brazilian ? [brazilian[3], brazilian[2], brazilian[1]] : iso ? iso.slice(1) : []
  if (!year) return ''
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  return date.getUTCMonth() === Number(month) - 1 ? toIso(date) : ''
}

const DAY = 86_400_000
/** Por quantos dias a versão aparece como nova. */
const NEW_FOR_DAYS = 15

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY

export function isNew({ date }: Release, today: string): boolean {
  if (!date) return false
  const days = daysBetween(date, today)
  return days >= 0 && days <= NEW_FOR_DAYS
}

/** "hoje", "ontem", "há 12 dias". Vazio para datas antigas ou futuras, em que a data basta. */
export function describeAge(date: string, today: string): string {
  const days = daysBetween(date, today)
  if (days < 0 || days > 60) return ''
  return days === 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`
}

export const filterReleases = (releases: Release[], search: string): Release[] =>
  releases.filter(({ name }) => simplify(name).includes(simplify(search)))

/** Nome e versão em colunas alinhadas, para colar em uma mensagem. */
export function listReleases(releases: Release[]): string {
  const width = Math.max(0, ...releases.map(({ name }) => name.length))
  return releases.map(({ name, version }) => `${name.padEnd(width + 2)}${version || 'não informada'}`).join('\n')
}

/** Lê a última lista, guardada no navegador. */
export function parseSavedReleases(saved: unknown): { releases: Release[]; readAt: number } | null {
  const { releases, readAt } = (saved ?? {}) as { releases?: unknown; readAt?: unknown }
  if (!Array.isArray(releases) || typeof readAt !== 'number') return null
  const isRelease = (item: unknown): item is Release => {
    const { name, version, date, link } = (item ?? {}) as Partial<Release>
    return [name, version, date, link].every((field) => typeof field === 'string')
  }
  if (!releases.every(isRelease)) return null
  // Listas guardadas antes do campo address não o têm.
  const fixed = releases.map((item) => ({ ...item, link: safeLink(item.link), address: String(item.address ?? '') }))
  return { releases: fixed, readAt }
}
