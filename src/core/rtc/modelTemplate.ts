/**
 * Estrutura das abas do "modelo de planilha da tributação" do iCompany que o
 * Normalizador preenche. As alíquotas e reduções vão como fração em célula
 * formatada como porcentagem (0,9% é guardado como 0,009), e os códigos (NCM,
 * CST, cClassTrib) vão como texto, para não perder os zeros à esquerda.
 *
 * Os nomes das abas e a ordem das colunas não podem mudar: a importação procura
 * por eles. Por isso ficam fixos aqui, iguais ao modelo.
 */

export interface ModelColumn {
  header: string
  /** Rótulo do agrupamento na primeira linha; só na primeira coluna do grupo. */
  group?: string
  kind: 'text' | 'percent'
}

export interface ModelSheet {
  name: string
  columns: ModelColumn[]
}

/** IBS_CBS: uma linha por NCM, com a regra geral e a exceção do art. 146. */
export const IBS_CBS_SHEET: ModelSheet = {
  name: 'IBS_CBS',
  columns: [
    { header: 'NCM', group: 'NCM', kind: 'text' },
    { header: 'Descrição (opcional)', kind: 'text' },
    { header: 'CST IBS/CBS', group: 'Regra geral', kind: 'text' },
    { header: 'cClassTrib', kind: 'text' },
    { header: 'Alíquota IBS', kind: 'percent' },
    { header: 'Alíquota CBS', kind: 'percent' },
    { header: 'Redução IBS', kind: 'percent' },
    { header: 'Redução CBS', kind: 'percent' },
    { header: 'CST IBS/CBS', group: 'Exceção (art. 146) — preencha só quando houver', kind: 'text' },
    { header: 'cClassTrib', kind: 'text' },
    { header: 'Redução IBS', kind: 'percent' },
    { header: 'Redução CBS', kind: 'percent' },
    { header: 'Fundamento legal', kind: 'text' },
    { header: 'Observação', kind: 'text' },
  ],
}

/** Produtos: uma linha por produto, o vínculo com o NCM e a conferência. */
export const PRODUTOS_SHEET: ModelSheet = {
  name: 'Produtos',
  columns: [
    { header: 'Código', group: 'Produto', kind: 'text' },
    { header: 'Descrição', kind: 'text' },
    { header: 'NCM', kind: 'text' },
    { header: 'Tabela de ICMS', group: 'Vínculo', kind: 'text' },
    { header: 'Conferência (não importar)', kind: 'text' },
  ],
}
