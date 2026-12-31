/**
 * Carrega o modelo RTC embutido (RTC_modelo.xlsx) uma vez: os bytes para preencher
 * e a tabela oficial de cClassTrib (aba Listas). Só no navegador — os testes leem
 * o arquivo do disco.
 */
import modeloUrl from './RTC_modelo.xlsx?url'
import { readWorkbook } from '../spreadsheet/readWorkbook'
import { lerListasOficiais, type ListasOficiais } from './oficiais'

export interface ModeloRtc {
  bytes: Uint8Array
  oficiais: ListasOficiais
}

let cache: Promise<ModeloRtc> | null = null

export function carregarModelo(): Promise<ModeloRtc> {
  cache ??= (async () => {
    const resposta = await fetch(modeloUrl)
    const bytes = new Uint8Array(await resposta.arrayBuffer())
    const wb = await readWorkbook(bytes)
    const listas = wb.sheets.find((s) => s.name === 'Listas')
    return { bytes, oficiais: listas ? lerListasOficiais(listas.rows) : (new Map() as ListasOficiais) }
  })()
  return cache
}
