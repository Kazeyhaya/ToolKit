import type { NamingSettings } from './settings'

/** Prefixos e sufixos de tabelas e colunas, como em a_produt e c_codigo. */

export type NameKind = 'table' | 'column'

/**
 * Aplica prefixo e sufixo ao nome. Só a última parte muda: "dbo.produt" vira "dbo.a_produt".
 * Um nome que já tem o prefixo ("a_produt") não o recebe de novo.
 */
export function applyNaming(kind: NameKind, name: string, naming: NamingSettings): string {
  const prefix = (kind === 'table' ? naming.tablePrefix : naming.columnPrefix).trim()
  const suffix = (kind === 'table' ? naming.tableSuffix : naming.columnSuffix).trim()

  const start = name.lastIndexOf('.') + 1
  const [, open, base, close] = /^([["`]?)(.*?)([\]"`]?)$/.exec(name.slice(start)) ?? []
  if (!base) return name

  const lower = base.toLowerCase()
  const addPrefix = !(isSeparated(prefix) && lower.startsWith(prefix.toLowerCase()))
  const addSuffix = !(isSeparated(suffix) && lower.endsWith(suffix.toLowerCase()))
  return (
    name.slice(0, start) +
    open +
    (addPrefix ? prefix : '') +
    base +
    (addSuffix ? suffix : '') +
    close
  )
}

/** Aplica a regra a uma lista simples ("codigo, descr"). Expressões ficam como digitadas. */
export function applyNamingToList(columns: string, naming: NamingSettings): string {
  const names = columns.split(',').map((name) => name.trim())
  const isSimple = names.every((name) => /^[\p{L}_][\p{L}\d_$#.]*$/u.test(name))
  return isSimple ? names.map((name) => applyNaming('column', name, naming)).join(', ') : columns
}

/**
 * Sem um separador, "c" no início de "codigo" pode ser só a primeira letra do nome.
 * Por isso a repetição só é evitada em afixos como "c_" e "_hist".
 */
const isSeparated = (affix: string) => /[^\p{L}\d]/u.test(affix)
