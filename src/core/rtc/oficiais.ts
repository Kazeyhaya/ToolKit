/**
 * Tabela oficial de cClassTrib, lida da aba Listas do modelo RTC. Portado da referência.
 */

import { codigo, numero, texto } from './texto'

export interface ClassTribOficial {
  cst: string
  cclasstrib: string
  descricao: string
  redCbs: number
  redIbsUf: number
  redIbsMun: number
}

export type ListasOficiais = Map<string, ClassTribOficial>

/**
 * Tabela de cClassTrib da aba Listas do modelo RTC (colunas A a H a partir da linha 3:
 * CST, cClassTrib, Descrição, Nomenclatura, Tipo, % Redução CBS, % Redução IBS UF, % Redução IBS Mun).
 */
export function lerListasOficiais(linhas: unknown[][]): ListasOficiais {
  const lista: ListasOficiais = new Map()
  for (const l of linhas.slice(2)) {
    const cst = codigo(l?.[0], 3)
    const cclasstrib = codigo(l?.[1], 6)
    if (cst.length !== 3 || cclasstrib.length !== 6) continue
    lista.set(cclasstrib, {
      cst,
      cclasstrib,
      descricao: texto(l?.[2]),
      redCbs: numero(l?.[5]) ?? 0,
      redIbsUf: numero(l?.[6]) ?? 0,
      redIbsMun: numero(l?.[7]) ?? 0,
    })
  }
  return lista
}
