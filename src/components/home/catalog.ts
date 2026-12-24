import type { ToolEntry } from '../../core/recommend'
import { NEEDS, TOOL_HELP, TOOL_KEYWORDS } from '../help/helpContent'
import { TOOL_GROUPS } from '../layout/tools'

/**
 * Reúne, para cada ferramenta do menu, o que o recomendador precisa: nome, descrição,
 * situação de uso, as necessidades ligadas a ela e as palavras-chave. "Versões" só
 * entra no servidor da empresa, porque vem do próprio menu, que já respeita isso.
 */
export function buildCatalog(): ToolEntry[] {
  return TOOL_GROUPS.flatMap(({ tools }) =>
    tools.map((tool) => ({
      mode: tool.value,
      label: tool.label,
      description: tool.description,
      when: TOOL_HELP[tool.value].when,
      needs: NEEDS.filter((item) => item.mode === tool.value).map((item) => item.need),
      keywords: TOOL_KEYWORDS[tool.value] ?? [],
    })),
  )
}
