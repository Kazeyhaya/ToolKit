import type { HelpLink } from '../types'
import articles from './rejectionArticles.json'

const BASE = 'https://www.nextcompany.com.br/base-wcompany/'

/**
 * Onde a base de conhecimento explica uma rejeição: o artigo dela ou, se ainda
 * não houver, a busca pelo número. Só o número vai no endereço, nada da nota.
 */
export function rejectionHelp(code: number): HelpLink {
  const slug = (articles as Record<string, string | undefined>)[code]
  if (slug) return { label: 'Como resolver', title: `Abrir o artigo da rejeição ${code}`, url: `${BASE}${slug}/` }
  return {
    label: 'Procurar na base',
    title: `Ainda não há artigo da rejeição ${code}: abrir a busca`,
    url: `${BASE}?s=${encodeURIComponent(`Rejeição ${code}`)}`,
  }
}
