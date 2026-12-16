/*
 * Atualiza a lista de artigos sobre rejeições publicados na base de conhecimento.
 * Rode com "npm run rejeicoes" quando houver artigos novos e faça o commit do resultado.
 */
import { writeFile } from 'node:fs/promises'

const API = 'https://www.nextcompany.com.br/base-wcompany/wp-json/wp/v2/posts'
const CATEGORY = 75 // "Rejeições NF-e"
const OUTPUT = new URL('../src/core/xml/rejectionArticles.json', import.meta.url)

const articles = {}
for (let page = 1, pages = 1; page <= pages; page++) {
  const response = await fetch(`${API}?categories=${CATEGORY}&per_page=100&page=${page}&_fields=slug`)
  if (!response.ok) throw new Error(`A base de conhecimento respondeu ${response.status}.`)
  pages = Number(response.headers.get('x-wp-totalpages')) || 1
  for (const { slug } of await response.json()) {
    const code = /(?:^|-)rejeicao-(\d{3,4})(?:-|$)/.exec(slug)?.[1]
    if (code) articles[code] = slug
    else console.warn(`Sem número de rejeição no endereço, ignorado: ${slug}`)
  }
}

const count = Object.keys(articles).length
if (!count) throw new Error('Nenhum artigo encontrado. A lista atual foi mantida.')
await writeFile(OUTPUT, `${JSON.stringify(articles, null, 2)}\n`)
console.log(`${count} artigos gravados em src/core/xml/rejectionArticles.json`)
