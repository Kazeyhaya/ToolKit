import { formatCnpj } from '../cnpj/cnpj'
import { DIALECTS } from '../dialects'
import { formatCpf } from '../nfe/accessKey'
import { toLiteral } from '../sql'
import { columnName, DEFAULT_TABLE, targetOf, type InsertTargets } from './insertTargets'
import { gtinDigit } from './gtin'
import { generateIe } from './ie'
import { NCMS, PRODUCTS, type Product, type ProductGroup } from './products'
import { cnpjDigits, cpfDigits } from '../xml/documents'

/** Dados fictícios para testes. Os documentos são sorteados e passam na validação dos dígitos. */

export type TestDataKind = 'cpf' | 'cnpj' | 'person' | 'company' | 'product' | 'ncm'

export interface TestDataOptions {
  kind: TestDataKind
  amount: number
  /** "" sorteia entre todos. */
  uf: string
  /** Grupo dos produtos e NCMs. "" sorteia entre todos. */
  group: ProductGroup | ''
  format: 'table' | 'insert'
  /** Tabela e nomes das colunas do INSERT, para cada tipo de dado. */
  targets: InsertTargets
  punctuation: boolean
  /** CNPJ com letras, o formato novo da Receita. */
  letters: boolean
  /** NCM como 0201.30.00. Os sistemas costumam gravar sem pontos. */
  ncmDots: boolean
  /** O mesmo número gera sempre os mesmos dados. */
  seed: number
}

export const MAX_AMOUNT = 1000

export const DEFAULT_TEST_DATA_OPTIONS: Omit<TestDataOptions, 'seed'> = {
  kind: 'person',
  amount: 10,
  uf: '',
  group: '',
  format: 'table',
  targets: {},
  punctuation: true,
  letters: false,
  ncmDots: false,
}

interface Capital {
  city: string
  ibge: string
  ddd: string
  /** Faixa dos três primeiros números do CEP. */
  zip: [from: number, to: number]
}

export const CAPITALS: Record<string, Capital> = {
  AC: { city: 'Rio Branco', ibge: '1200401', ddd: '68', zip: [699, 699] },
  AL: { city: 'Maceió', ibge: '2704302', ddd: '82', zip: [570, 570] },
  AM: { city: 'Manaus', ibge: '1302603', ddd: '92', zip: [690, 690] },
  AP: { city: 'Macapá', ibge: '1600303', ddd: '96', zip: [689, 689] },
  BA: { city: 'Salvador', ibge: '2927408', ddd: '71', zip: [400, 415] },
  CE: { city: 'Fortaleza', ibge: '2304400', ddd: '85', zip: [600, 608] },
  DF: { city: 'Brasília', ibge: '5300108', ddd: '61', zip: [700, 708] },
  ES: { city: 'Vitória', ibge: '3205309', ddd: '27', zip: [290, 290] },
  GO: { city: 'Goiânia', ibge: '5208707', ddd: '62', zip: [740, 747] },
  MA: { city: 'São Luís', ibge: '2111300', ddd: '98', zip: [650, 650] },
  MG: { city: 'Belo Horizonte', ibge: '3106200', ddd: '31', zip: [300, 319] },
  MS: { city: 'Campo Grande', ibge: '5002704', ddd: '67', zip: [790, 790] },
  MT: { city: 'Cuiabá', ibge: '5103403', ddd: '65', zip: [780, 780] },
  PA: { city: 'Belém', ibge: '1501402', ddd: '91', zip: [660, 666] },
  PB: { city: 'João Pessoa', ibge: '2507507', ddd: '83', zip: [580, 580] },
  PE: { city: 'Recife', ibge: '2611606', ddd: '81', zip: [500, 520] },
  PI: { city: 'Teresina', ibge: '2211001', ddd: '86', zip: [640, 640] },
  PR: { city: 'Curitiba', ibge: '4106902', ddd: '41', zip: [800, 825] },
  RJ: { city: 'Rio de Janeiro', ibge: '3304557', ddd: '21', zip: [200, 227] },
  RN: { city: 'Natal', ibge: '2408102', ddd: '84', zip: [590, 590] },
  RO: { city: 'Porto Velho', ibge: '1100205', ddd: '69', zip: [768, 768] },
  RR: { city: 'Boa Vista', ibge: '1400100', ddd: '95', zip: [693, 693] },
  RS: { city: 'Porto Alegre', ibge: '4314902', ddd: '51', zip: [900, 915] },
  SC: { city: 'Florianópolis', ibge: '4205407', ddd: '48', zip: [880, 880] },
  SE: { city: 'Aracaju', ibge: '2800308', ddd: '79', zip: [490, 490] },
  SP: { city: 'São Paulo', ibge: '3550308', ddd: '11', zip: [10, 58] },
  TO: { city: 'Palmas', ibge: '1721000', ddd: '63', zip: [770, 770] },
}

const list = (text: string) => text.split(',')
const FIRST_NAMES = list(
  'Ana,Antônio,Beatriz,Bruno,Camila,Carlos,Daniela,Diego,Eduardo,Fernanda,Gabriel,Helena,Igor,Isabela,João,Juliana,' +
    'Larissa,Lucas,Marcos,Mariana,Natália,Otávio,Patrícia,Paulo,Rafael,Renata,Sérgio,Tatiana,Vanessa,Vítor',
)
const LAST_NAMES = list(
  "Almeida,Alves,Araújo,Barbosa,Cardoso,Carvalho,Costa,D'Ávila,Dias,Ferreira,Gomes,Gonçalves,Lima,Lopes,Martins," +
    'Melo,Moreira,Nascimento,Oliveira,Pereira,Ramos,Ribeiro,Rocha,Santos,Silva,Souza,Teixeira,Vieira',
)
const BUSINESSES = list(
  'Alimentos,Materiais de Construção,Autopeças,Farmácia,Papelaria,Distribuidora,Confecções,Eletrônicos,Padaria,Móveis',
)
const STREETS = list(
  'Rua das Flores,Avenida Brasil,Rua São João,Rua Sete de Setembro,Avenida Central,Rua das Palmeiras,Travessa do Comércio',
)
const DISTRICTS = list('Centro,Jardim América,Boa Vista,Santo Antônio,Vila Nova,São José')

/** Sorteio que se repete com a mesma semente (mulberry32). */
function createRandom(seed: number) {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
  const between = (min: number, max: number) => min + Math.floor(next() * (max - min + 1))
  return {
    between,
    shuffle: <T>(items: readonly T[]): T[] => {
      const order = [...items]
      for (let i = order.length - 1; i > 0; i--) {
        const j = between(0, i)
        ;[order[i], order[j]] = [order[j], order[i]]
      }
      return order
    },
    pick: <T>(items: readonly T[]): T => items[between(0, items.length - 1)],
    chars: (length: number, alphabet = '0123456789') =>
      Array.from({ length }, () => alphabet[between(0, alphabet.length - 1)]).join(''),
  }
}

type Random = ReturnType<typeof createRandom>
type DataRow = Record<string, string>

function createCpf(random: Random, { punctuation }: TestDataOptions): string {
  let base = random.chars(9)
  while (/^(.)\1+$/.test(base)) base = random.chars(9)
  const cpf = base + cpfDigits(base)
  return punctuation ? formatCpf(cpf) : cpf
}

function createCnpj(random: Random, { punctuation, letters }: TestDataOptions): string {
  const alphabet = letters ? '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ' : undefined
  const base = `${random.chars(8, alphabet)}0001`
  const cnpj = base + cnpjDigits(base)
  return punctuation ? formatCnpj(cnpj) : cnpj
}

const toMailbox = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[^A-Za-z ]/g, '')
    .toLowerCase()
    .replaceAll(' ', '.')

function createContact(random: Random, { uf, punctuation }: TestDataOptions, name: string): DataRow {
  const state = Object.hasOwn(CAPITALS, uf) ? uf : random.pick(Object.keys(CAPITALS))
  const { city, ibge, ddd, zip } = CAPITALS[state]
  const zipStart = String(random.between(...zip)).padStart(3, '0') + random.chars(2)
  const zipEnd = random.chars(3)
  const phone = [`9${random.chars(4)}`, random.chars(4)]
  return {
    // example.com é reservado para testes: nenhum e-mail chega a alguém.
    email: `${toMailbox(name)}@example.com`,
    telefone: punctuation ? `(${ddd}) ${phone.join('-')}` : ddd + phone.join(''),
    cep: punctuation ? `${zipStart}-${zipEnd}` : zipStart + zipEnd,
    endereco: random.pick(STREETS),
    numero: String(random.between(1, 2500)),
    bairro: random.pick(DISTRICTS),
    cidade: city,
    uf: state,
    codigo_ibge: ibge,
  }
}

const twoDigits = (value: number) => String(value).padStart(2, '0')

type ProductKind = 'product' | 'ncm'
const isProductKind = (kind: TestDataKind): kind is ProductKind => kind === 'product' || kind === 'ncm'

/** Os nomes das propriedades são os das colunas, no cabeçalho e no INSERT. */
function createRow(random: Random, kind: Exclude<TestDataKind, ProductKind>, options: TestDataOptions): DataRow {
  switch (kind) {
    case 'cpf':
      return { cpf: createCpf(random, options) }
    case 'cnpj':
      return { cnpj: createCnpj(random, options) }
    case 'person': {
      const name = `${random.pick(FIRST_NAMES)} ${random.pick(LAST_NAMES)} ${random.pick(LAST_NAMES)}`
      const birth = [random.between(1950, 2005), random.between(1, 12), random.between(1, 28)]
      return {
        nome: name,
        cpf: createCpf(random, options),
        nascimento: birth.map(twoDigits).join('-'),
        ...createContact(random, options, name),
      }
    }
    case 'company': {
      const owner = random.pick(LAST_NAMES)
      const business = random.pick(BUSINESSES)
      const cnpj = createCnpj(random, options)
      const contact = createContact(random, options, `contato ${owner}`)
      return {
        razao_social: `${owner} ${business} Ltda`,
        nome_fantasia: `${business} ${owner}`,
        cnpj,
        // Válida pela regra do estado do endereço, como a SEFAZ confere na nota.
        inscricao_estadual: generateIe(contact.uf, (count) => random.chars(count)),
        ...contact,
      }
    }
  }
}

const formatNcm = (ncm: string, { ncmDots }: TestDataOptions) => (ncmDots ? ncm.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3') : ncm)

/** Produtos ou NCMs do grupo escolhido, ou de todos. */
export function catalogOf(kind: ProductKind, group: TestDataOptions['group']): Product[] {
  const all = kind === 'ncm' ? NCMS : PRODUCTS
  return group ? all.filter((product) => product.group === group) : all
}

/** Produtos diferentes até a lista acabar; depois ela recomeça, com outro código e preço. */
function createProducts(random: Random, options: TestDataOptions, catalog: Product[], amount: number): DataRow[] {
  const products = random.shuffle(catalog)
  const firstCode = random.between(1, 99999 - MAX_AMOUNT)
  return Array.from({ length: amount }, (_, index): DataRow => {
    const { name, ncm, unit, group, price } = products[index % products.length]
    if (options.kind === 'ncm') return { ncm: formatNcm(ncm, options), descricao: name, grupo: group }
    const value = `${random.between(price[0], price[1] - 1)}.${twoDigits(random.between(0, 99))}`
    // 789 é o prefixo do Brasil. O dígito confere, mas o número pode ser de um produto real.
    const barcode = `789${random.chars(9)}`
    return {
      codigo: String(firstCode + index).padStart(5, '0'),
      descricao: name,
      ean: barcode + gtinDigit(barcode),
      ncm: formatNcm(ncm, options),
      unidade: unit,
      preco: options.format === 'table' ? value.replace('.', ',') : value,
      grupo: group,
    }
  })
}

export interface TestData {
  text: string
  rows: number
  /** Nomes padrão das colunas geradas. */
  columns: string[]
  /** Os valores de cada linha, para copiar uma coluna só. */
  data: DataRow[]
}

/** Os valores de uma coluna, um por linha, sem o cabeçalho. */
export const columnText = (data: DataRow[], column: string) => data.map((row) => row[column]).join('\n')

export function generateTestData(options: TestDataOptions): TestData {
  const random = createRandom(options.seed)
  const amount = Math.min(MAX_AMOUNT, Math.max(1, options.amount))
  const { kind } = options
  let rows: DataRow[]
  if (isProductKind(kind)) {
    const catalog = catalogOf(kind, options.group)
    rows = createProducts(random, options, catalog, kind === 'ncm' ? Math.min(amount, catalog.length) : amount)
  } else rows = Array.from({ length: amount }, () => createRow(random, kind, options))
  const columns = Object.keys(rows[0])

  if (options.format === 'insert') {
    // Um INSERT por linha, com aspas comuns: serve em qualquer banco.
    const target = targetOf(options.targets, kind)
    const nameOf = (column: string) => columnName(target.columns, column).trim()
    const used = columns.filter(nameOf)
    if (!used.length) return { text: '', rows: 0, columns, data: rows }
    const head = `INSERT INTO ${target.table.trim() || DEFAULT_TABLE} (${used.map(nameOf).join(', ')}) VALUES`
    const write = (row: DataRow) => used.map((column) => toLiteral(row[column], true, DIALECTS.generic)).join(', ')
    return { text: rows.map((row) => `${head} (${write(row)});`).join('\n'), rows: rows.length, columns, data: rows }
  }
  const lines = rows.map((row) => columns.map((column) => row[column]).join('\t'))
  return { text: (columns.length > 1 ? [columns.join('\t'), ...lines] : lines).join('\n'), rows: rows.length, columns, data: rows }
}
