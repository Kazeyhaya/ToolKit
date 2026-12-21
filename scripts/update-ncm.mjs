/*
 * Atualiza a tabela de NCM de "Consultar NCM" com a versão vigente do Siscomex.
 * Rode com "npm run ncm" quando sair uma Resolução Gecex nova e faça o commit do resultado.
 * Sem internet, passe o arquivo baixado: node scripts/update-ncm.mjs tabela.json
 */
import { readFile, writeFile } from 'node:fs/promises'

const SOURCE = 'https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json'
const OUTPUT = new URL('../public/ncm.json', import.meta.url)

const file = process.argv[2]
let text
if (file) text = await readFile(file, 'utf8')
else {
  const response = await fetch(SOURCE)
  if (!response.ok) throw new Error(`O Siscomex respondeu ${response.status}. A tabela atual foi mantida.`)
  text = await response.text()
}
const source = JSON.parse(text.replace(/^\uFEFF/, ''))
const items = source.Nomenclaturas
if (!Array.isArray(items) || items.length < 10_000) throw new Error('A tabela veio incompleta. A tabela atual foi mantida.')

const date = /\d{2}\/\d{2}\/\d{4}/.exec(source.Data_Ultima_Atualizacao_NCM)?.[0]
if (!date) throw new Error(`Data da tabela não reconhecida: ${source.Data_Ultima_Atualizacao_NCM}`)

// O Siscomex marca nomes científicos com <i>: no site, o texto vai sem marcação.
const clean = (description) => description.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
const today = new Date()
const isCurrent = ({ Data_Inicio, Data_Fim }) => {
  const toDate = (value) => new Date(value.split('/').reverse().join('-'))
  return toDate(Data_Inicio) <= today && toDate(Data_Fim) >= today
}

const table = {
  date,
  act: source.Ato,
  items: items.filter(isCurrent).map((item) => [item.Codigo.replaceAll('.', ''), clean(item.Descricao)]),
}
await writeFile(OUTPUT, JSON.stringify(table))
const leaves = table.items.filter(([code]) => code.length === 8).length
console.log(`Tabela de ${date} (${source.Ato}): ${leaves} NCMs de 8 dígitos gravados em public/ncm.json`)
