import { SHEET_URL } from '../../core/releases/source'
import type { Mode, ToolMode } from '../../core/types'
import type { IconName } from '../ui/Icon'

export interface ToolOption<M extends Mode = ToolMode> {
  value: M
  label: string
  icon: IconName
  /** Aparece embaixo do título da página. */
  description: string
}

const RELEASES_OPTION: ToolOption = {
  value: 'releases',
  label: 'Versões',
  icon: 'package',
  description: 'Mostra a última versão de cada sistema, com o link para baixar ou abrir.',
}

/** Ferramentas na ordem do menu lateral. Uma ferramenta nova entra aqui. */
export const TOOL_GROUPS: { title: string; tools: ToolOption[] }[] = [
  {
    title: 'SQL',
    tools: [
      {
        value: 'select',
        label: 'Gerar SQL',
        icon: 'filter',
        description: 'Monta SELECT, UPDATE, INSERT ou DELETE em um formulário, com as condições do WHERE.',
      },
      {
        value: 'in',
        label: 'Lista para IN',
        icon: 'list',
        description: 'Transforma uma lista de códigos na cláusula IN do SQL.',
      },
      {
        value: 'update',
        label: 'UPDATE por código',
        icon: 'edit',
        description: 'Transforma duas colunas do Excel em um UPDATE por linha.',
      },
      {
        value: 'templates',
        label: 'Modelos de script',
        icon: 'template',
        description: 'Scripts que a equipe repete, como trocar um NCM ou copiar a tributação de um produto modelo.',
      },
      {
        value: 'format',
        label: 'Formatar SQL',
        icon: 'code',
        description: 'Organiza um SQL bagunçado sem mudar o que ele faz.',
      },
      {
        value: 'sqldiff',
        label: 'Comparar SQL',
        icon: 'diff',
        description: 'Mostra o que mudou de um SQL para o outro, sem contar espaços e maiúsculas.',
      },
    ],
  },
  {
    title: 'Planilhas e listas',
    tools: [
      {
        value: 'excel',
        label: 'SQL e Excel',
        icon: 'sheet',
        description: 'Transforma um SQL em fórmula do Excel, e uma fórmula no SQL que ela gera.',
      },
      {
        value: 'compare',
        label: 'Comparar listas',
        icon: 'compare',
        description: 'Mostra o que falta entre duas listas, ou onde duas colunas da planilha divergem.',
      },
      {
        value: 'csv',
        label: 'Formatar CSV',
        icon: 'table',
        description: 'Confere o CSV, troca o separador e converte em planilha do Excel (.xlsx) ou JSON.',
      },
      {
        value: 'json',
        label: 'Formatar JSON',
        icon: 'braces',
        description: 'Organiza o JSON, aponta o erro e transforma listas em tabela ou CSV.',
      },
    ],
  },
  {
    title: 'Notas fiscais',
    tools: [
      {
        value: 'xml',
        label: 'Validar XML',
        icon: 'fileCheck',
        description: 'Organiza o XML da nota e aponta os erros de esquema e das regras da SEFAZ.',
      },
      {
        value: 'nfe',
        label: 'NF-e Toolkit',
        icon: 'receipt',
        description: 'Explica e formata chaves de acesso, mostra a nota do XML na tela e o texto de cada rejeição.',
      },
      {
        value: 'ncm',
        label: 'Consultar NCM',
        icon: 'tag',
        description: 'Procura na tabela vigente pelo código ou pela descrição, e confere listas de NCM.',
      },
      {
        value: 'taxes',
        label: 'Calcular impostos',
        icon: 'calculator',
        description: 'Calcula os impostos de um item em 2026 e 2027, e recalcula a nota do XML quando um valor muda.',
      },
      {
        value: 'rtc',
        label: 'Normalizador RTC',
        icon: 'wand',
        description: 'Transforma a planilha de tributação do cliente no modelo de importação de IBS/CBS do iCompany.',
      },
    ],
  },
  {
    title: 'Cadastros',
    tools: [
      {
        value: 'cnpj',
        label: 'Consultar CNPJ',
        icon: 'building',
        description: 'Busca os dados públicos de uma empresa pelo CNPJ.',
      },
      {
        value: 'documents',
        label: 'Validar documentos',
        icon: 'idCheck',
        description: 'Confere uma lista de CPF, CNPJ, Inscrição Estadual ou código de barras e mostra o motivo de cada erro.',
      },
      {
        value: 'testdata',
        label: 'Dados de teste',
        icon: 'dice',
        description: 'Gera pessoas, empresas, produtos com NCM e documentos fictícios para testar o sistema.',
      },
    ],
  },
  {
    title: 'Utilidades',
    tools: [
      {
        value: 'text',
        label: 'Textos e códigos',
        icon: 'text',
        description: 'Limpa textos e listas, abre Base64 e calcula hashes.',
      },
      {
        value: 'dates',
        label: 'Calcular datas',
        icon: 'calendar',
        description: 'Conta os dias entre duas datas e soma ou subtrai prazos.',
      },
      // Só no servidor da empresa, onde o build recebe o link da planilha.
      ...(SHEET_URL ? [RELEASES_OPTION] : []),
    ],
  },
]

/** Fica no topo do menu, antes dos grupos. */
export const HOME_OPTION: ToolOption<'home'> = {
  value: 'home',
  label: 'Início',
  icon: 'home',
  description: 'Diga o que precisa fazer e o ToolKit indica a ferramenta certa.',
}

/** Fica separada, no fim do menu. */
export const HELP_OPTION: ToolOption<'help'> = {
  value: 'help',
  label: 'Ajuda',
  icon: 'help',
  description: 'O que o ToolKit faz e como usar cada ferramenta.',
}

export const findTool = (mode: Mode): ToolOption<Mode> =>
  [HOME_OPTION, ...TOOL_GROUPS.flatMap(({ tools }) => tools), RELEASES_OPTION, HELP_OPTION].find(({ value }) => value === mode)!
