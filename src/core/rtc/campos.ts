/**
 * Campos do modelo de importação IBS/CBS/IS do iCompany e os cabeçalhos conhecidos
 * para reconhecer as colunas da planilha do cliente. Portado do app de referência.
 */

export type CampoId =
  | 'produto'
  | 'descricaoProduto'
  | 'ncm'
  | 'cst'
  | 'cclasstrib'
  | 'descricaoRegra'
  | 'cbsAliq'
  | 'cbsRed'
  | 'cbsDif'
  | 'ibsUfAliq'
  | 'ibsMunAliq'
  | 'ibsUfRed'
  | 'ibsMunRed'
  | 'ibsDif'
  | 'isCst'
  | 'isClassTrib'
  | 'isAliq'

export type TipoCampo = 'codigo' | 'texto' | 'percentual'

export interface Campo {
  id: CampoId
  rotulo: string
  grupo: 'Produto' | 'Classificação' | 'CBS' | 'IBS' | 'Imposto Seletivo'
  tipo: TipoCampo
  obrigatorio: boolean
  /** Valor fixo sugerido quando a planilha não tem a coluna. */
  padrao?: string
  /** Redução e diferimento: sugere ×100 quando a coluna vem em fração (0,6 = 60%). */
  podeSerFracao?: boolean
  /** Cabeçalhos conhecidos, já em chave() (minúsculo, sem acento, só letras e números). */
  sinonimos: string[]
}

export const CAMPOS: Campo[] = [
  {
    id: 'produto',
    rotulo: 'Código do produto',
    grupo: 'Produto',
    tipo: 'codigo',
    obrigatorio: false,
    sinonimos: [
      'codigoprod',
      'codprod',
      'codigoproduto',
      'codproduto',
      'codigo',
      'cod',
      'coditem',
      'codigoitem',
      'idproduto',
      'sku',
      'produto',
    ],
  },
  {
    id: 'descricaoProduto',
    rotulo: 'Descrição do produto',
    grupo: 'Produto',
    tipo: 'texto',
    obrigatorio: false,
    sinonimos: [
      'descricao',
      'descricaoproduto',
      'produtodescricao',
      'nomeproduto',
      'descricaoitem',
      'descricaodoproduto',
      'descricaodoprodutooperacao',
      'nome',
      'produto',
    ],
  },
  {
    id: 'ncm',
    rotulo: 'NCM',
    grupo: 'Classificação',
    tipo: 'codigo',
    obrigatorio: true,
    sinonimos: ['ncm', 'codigoncm', 'ncmsh', 'codncm'],
  },
  {
    id: 'cst',
    rotulo: 'CST IBS/CBS',
    grupo: 'Classificação',
    tipo: 'codigo',
    obrigatorio: true,
    sinonimos: ['cst', 'cstibscbs', 'cstibs', 'cstcbs', 'cstibsecbs'],
  },
  {
    id: 'cclasstrib',
    rotulo: 'cClassTrib',
    grupo: 'Classificação',
    tipo: 'codigo',
    obrigatorio: true,
    sinonimos: [
      'cclasstrib',
      'classtrib',
      'cclasstribibscbs',
      'classificacaotributaria',
      'codclasstrib',
      'cclasstribcodigodeclassificacaotributaria',
    ],
  },
  {
    id: 'descricaoRegra',
    rotulo: 'Descrição da regra',
    grupo: 'Classificação',
    tipo: 'texto',
    obrigatorio: false,
    sinonimos: ['descricaocclasstrib', 'descricaoclasstrib', 'descricaoclassificacao'],
  },
  {
    id: 'cbsAliq',
    rotulo: 'CBS alíquota %',
    grupo: 'CBS',
    tipo: 'percentual',
    obrigatorio: true,
    padrao: '0,9',
    sinonimos: ['aliqrefcbs', 'aliquotacbs', 'cbsaliquota', 'aliqcbs', 'aliquotarefcbs', 'cbs'],
  },
  {
    id: 'cbsRed',
    rotulo: 'CBS redução %',
    grupo: 'CBS',
    tipo: 'percentual',
    obrigatorio: false,
    padrao: '0',
    podeSerFracao: true,
    sinonimos: [
      'beneficiocbs',
      'reducaocbs',
      'cbsreducao',
      'redcbs',
      'percreducaocbs',
      'red',
      'reducao',
      'predaliq',
      'dereducaodaaliquota',
      'dereducaodaaliquotapredaliq',
    ],
  },
  {
    id: 'cbsDif',
    rotulo: 'CBS diferimento %',
    grupo: 'CBS',
    tipo: 'percentual',
    obrigatorio: false,
    padrao: '0',
    podeSerFracao: true,
    sinonimos: ['diferimentocbs', 'cbsdiferimento', 'difcbs'],
  },
  {
    id: 'ibsUfAliq',
    rotulo: 'IBS UF alíquota %',
    grupo: 'IBS',
    tipo: 'percentual',
    obrigatorio: true,
    padrao: '0,1',
    sinonimos: [
      'aliqrefibs',
      'aliquotaibs',
      'aliqibs',
      'ibsaliquota',
      'aliqibsuf',
      'ibsufaliquota',
      'aliquotaibsuf',
      'aliquotarefibs',
      'aliqibsestadual',
      'aliquotaibsestadual',
      'ibs',
      'ibsuf',
    ],
  },
  {
    id: 'ibsMunAliq',
    rotulo: 'IBS Mun alíquota %',
    grupo: 'IBS',
    tipo: 'percentual',
    obrigatorio: false,
    padrao: '0',
    sinonimos: [
      'aliqibsmun',
      'ibsmunaliquota',
      'aliquotaibsmunicipal',
      'aliqibsmunicipal',
      'aliquotaibsmun',
      'ibsmun',
      'ibsmunicipal',
    ],
  },
  {
    id: 'ibsUfRed',
    rotulo: 'IBS UF redução %',
    grupo: 'IBS',
    tipo: 'percentual',
    obrigatorio: false,
    padrao: '0',
    podeSerFracao: true,
    sinonimos: [
      'beneficioibs',
      'reducaoibs',
      'ibsreducao',
      'reducaoibsuf',
      'ibsufreducao',
      'redibs',
      'percreducaoibs',
      'red',
      'reducao',
      'predaliq',
      'dereducaodaaliquota',
      'dereducaodaaliquotapredaliq',
    ],
  },
  {
    id: 'ibsMunRed',
    rotulo: 'IBS Mun redução %',
    grupo: 'IBS',
    tipo: 'percentual',
    obrigatorio: false,
    padrao: '0',
    podeSerFracao: true,
    sinonimos: [
      'reducaoibsmun',
      'ibsmunreducao',
      'reducaoibsmunicipal',
      'beneficioibsmun',
      'beneficioibs',
      'reducaoibs',
      'red',
      'reducao',
      'predaliq',
      'dereducaodaaliquota',
      'dereducaodaaliquotapredaliq',
    ],
  },
  {
    id: 'ibsDif',
    rotulo: 'IBS diferimento %',
    grupo: 'IBS',
    tipo: 'percentual',
    obrigatorio: false,
    padrao: '0',
    podeSerFracao: true,
    sinonimos: ['diferimentoibs', 'ibsdiferimento', 'difibs'],
  },
  {
    id: 'isCst',
    rotulo: 'IS – CST',
    grupo: 'Imposto Seletivo',
    tipo: 'codigo',
    obrigatorio: false,
    sinonimos: ['iscst', 'cstis', 'cstimpostoseletivo'],
  },
  {
    id: 'isClassTrib',
    rotulo: 'IS – cClassTrib',
    grupo: 'Imposto Seletivo',
    tipo: 'codigo',
    obrigatorio: false,
    sinonimos: ['isclasstrib', 'iscclasstrib', 'cclasstribis', 'classtribis'],
  },
  {
    id: 'isAliq',
    rotulo: 'IS alíquota %',
    grupo: 'Imposto Seletivo',
    tipo: 'percentual',
    obrigatorio: false,
    padrao: '0',
    sinonimos: ['isaliquota', 'aliquotais', 'aliqis', 'aliquotaimpostoseletivo'],
  },
]

export const CAMPO = Object.fromEntries(CAMPOS.map((c) => [c.id, c])) as Record<CampoId, Campo>

/** Os campos de tributação que formam a regra (a_trib_rt). */
export const CAMPOS_REGRA: CampoId[] = [
  'cst',
  'cclasstrib',
  'cbsAliq',
  'cbsRed',
  'cbsDif',
  'ibsUfAliq',
  'ibsMunAliq',
  'ibsUfRed',
  'ibsMunRed',
  'ibsDif',
  'isCst',
  'isClassTrib',
  'isAliq',
]
