import { readReleases, ReleasesError, sheetCsvUrl, sheetViewUrl, type Release } from './releases'

/**
 * Planilha do Google com as versões: o link de compartilhar, com "Qualquer pessoa com o link
 * pode ver", ou o de "Publicar na web". Vem da variável VITE_RELEASES_URL, só no build do
 * servidor da empresa: sem ela, a ferramenta Versões não aparece no menu.
 */
export const SHEET_URL: string = sheetCsvUrl(import.meta.env.VITE_RELEASES_URL ?? '')

/** O mesmo link, no formato de abrir a planilha no navegador. Vazio quando não dá para montar. */
export const SHEET_VIEW_URL: string = sheetViewUrl(import.meta.env.VITE_RELEASES_URL ?? '')

const TIMEOUT_MS = 20_000

/** Baixa e lê a planilha. Nenhum dado é enviado. Os erros já vêm explicados em português. */
export async function fetchReleases(signal: AbortSignal): Promise<Release[]> {
  let response: Response
  let text: string
  try {
    response = await fetch(SHEET_URL, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
      cache: 'no-cache',
    })
    text = await response.text()
  } catch (cause) {
    throw new ReleasesError('A planilha não respondeu. Confira a internet e tente de novo.', { cause })
  }
  if (!response.ok) {
    throw new ReleasesError(`A planilha não abriu (erro ${response.status}). Confira se ela continua publicada na web.`)
  }
  return readReleases(text)
}
