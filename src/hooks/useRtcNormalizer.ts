import { useState } from 'react'
import type { CampoId } from '../core/rtc/campos'
import {
  cabecalhos,
  detectarCabecalho,
  mapeamentoVazio,
  sugerirMapeamento,
  type Mapeamento,
  type Origem,
} from '../core/rtc/mapeamento'
import { readWorkbook, type SheetData } from '../core/spreadsheet/readWorkbook'

/**
 * Estado do "Normalizador RTC". Fica só na memória: a planilha do cliente não é
 * salva no navegador nem sai do computador.
 */
export type RtcStatus = 'empty' | 'loading' | 'ready' | 'error'

export interface RtcState {
  fileName: string
  sheets: SheetData[]
  sheetIndex: number
  /** Índice (base 0) da linha de cabeçalho na aba; os dados começam na seguinte. */
  linhaCabecalho: number
  mapeamento: Mapeamento
  /** Lojas e tabelas de ICMS para a aba ICMS_CFOP (texto, separado por espaço/vírgula). */
  lojas: string
  tabelas: string
  status: RtcStatus
  error: string
}

const INITIAL: RtcState = {
  fileName: '',
  sheets: [],
  sheetIndex: 0,
  linhaCabecalho: 0,
  mapeamento: mapeamentoVazio(),
  lojas: '',
  tabelas: '',
  status: 'empty',
  error: '',
}

/** Recalcula o de-para sugerido para uma aba e uma linha de cabeçalho. */
function automap(sheet: SheetData | undefined, linhaCabecalho: number): Mapeamento {
  if (!sheet) return mapeamentoVazio()
  const cabs = cabecalhos(sheet.rows, linhaCabecalho)
  return sugerirMapeamento(cabs, sheet.rows.slice(linhaCabecalho + 1))
}

export function useRtcNormalizer() {
  const [state, setState] = useState<RtcState>(INITIAL)

  const openFile = async (file: File) => {
    setState((current) => ({ ...current, status: 'loading', fileName: file.name, error: '' }))
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { sheets } = await readWorkbook(bytes)
      const comDados = sheets.filter((sheet) => sheet.rows.some((row) => row.some((cell) => cell.trim())))
      if (comDados.length === 0) throw new Error('A planilha não tem linhas para ler.')
      const linhaCabecalho = detectarCabecalho(comDados[0].rows)
      setState({
        ...INITIAL,
        fileName: file.name,
        sheets: comDados,
        status: 'ready',
        linhaCabecalho,
        mapeamento: automap(comDados[0], linhaCabecalho),
      })
    } catch (error) {
      setState({
        ...INITIAL,
        fileName: file.name,
        status: 'error',
        error: error instanceof Error ? error.message : 'Não foi possível ler o arquivo.',
      })
    }
  }

  const chooseSheet = (sheetIndex: number) =>
    setState((current) => {
      const sheet = current.sheets[sheetIndex]
      const linhaCabecalho = detectarCabecalho(sheet?.rows ?? [])
      return { ...current, sheetIndex, linhaCabecalho, mapeamento: automap(sheet, linhaCabecalho) }
    })

  const setLinhaCabecalho = (linhaCabecalho: number) =>
    setState((current) => ({
      ...current,
      linhaCabecalho,
      mapeamento: automap(current.sheets[current.sheetIndex], linhaCabecalho),
    }))

  const setOrigem = (id: CampoId, origem: Origem) =>
    setState((current) => ({ ...current, mapeamento: { ...current.mapeamento, [id]: origem } }))

  const setLojas = (lojas: string) => setState((current) => ({ ...current, lojas }))
  const setTabelas = (tabelas: string) => setState((current) => ({ ...current, tabelas }))

  const reset = () => setState(INITIAL)

  return { state, openFile, chooseSheet, setLinhaCabecalho, setOrigem, setLojas, setTabelas, reset }
}
