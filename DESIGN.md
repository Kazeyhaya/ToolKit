---
name: ToolKit
description: Bancada de trabalho para gerar SQL e conferir notas fiscais
colors:
  accent: "#0e6b73"
  accent-ink: "#ffffff"
  accent-soft: "#dceff0"
  brand-end: "#3f51c4"
  page: "#e8eef3"
  panel: "#ffffff"
  side: "#f5f7fa"
  line: "#d3dbe5"
  ink: "#18212f"
  muted: "#566175"
  danger: "#b3261e"
  warning: "#8a5300"
typography:
  title:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "1.07rem"
    fontWeight: 700
  body:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  code:
    fontFamily: "Cascadia Code, Cascadia Mono, ui-monospace, Consolas, monospace"
    fontSize: "13.5px"
    lineHeight: 1.6
rounded:
  control: "8px"
  detail: "5px"
  card: "12px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    padding: "4px 12px"
  card:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.card}"
  menu-item-selected:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    padding: "0 10px"
---

# Design System: ToolKit

Os valores acima são do tema claro. A fonte de verdade, com os dois temas, é `src/styles/tokens.css`.

## Overview

**Creative North Star: "Bancada de trabalho"**

Uma tela calma, em que os dados e o SQL chamam mais atenção que a interface: menu à esquerda, nome da ferramenta no alto e cartões claros sobre um fundo levemente azulado. O verde-azulado com azul é a identidade da ferramenta, escolhida por quem a usa: não trocar a paleta sem pedido explícito.

## Colors

- **Verde-azulado** (`--accent`): ferramenta atual no menu, foco, caixas marcadas e seleção de texto.
- **Degradê da marca** (`--brand`, de verde-azulado a azul): só no nome da ferramenta, no ícone e na ação principal.
- **Cinza-azulado** (`--page`, `--side`, `--line`): fundo da página, numeração, faixas de status e bordas. O trilho das escolhas lado a lado usa `--well`, com a opção marcada em `--raised`.
- **Estados** (`--danger`, `--warning`, `--info`, `--success`): sempre com ícone ou texto junto, nunca só a cor.

**The One Action Rule.** Cada painel tem no máximo um botão com o degradê. Opções ligadas usam `--accent-soft`.

**Exceção: Visualizador DANFe.** É sempre azul-marinho, nos dois temas, a pedido de quem usa, para não ser confundido com o documento impresso. As cores ficam em `components/nfe/DanfeViewer.module.css`, que troca os tokens só ali dentro. O topo mostra de relance emitente, número, valor, chave e situação; abaixo, cada seção é um bloco de campos colados, como no formulário impresso, que crescem até fechar a linha. Valor zerado fica apagado.

### Sintaxe

SELECT azul, INSERT verde, UPDATE laranja e DELETE vermelho, em negrito. Demais comandos em violeta, funções em magenta, tabelas em ciano e negrito, colunas em azul-aço, textos em terra, números em oliva e comentários em cinza. Tokens `--sql-*`. No XML, tags em azul e atributos em magenta (`--xml-*`). No JSON, nomes dos campos em azul e negrito (`--json-name`), `true`, `false` e `null` em violeta, pontuação em cinza e uma linha vertical por nível.

## Typography

Uma família para a interface e uma monoespaçada só para código e dados. A hierarquia vem do peso (400, 600 e 700) e de três tamanhos: nome da ferramenta (1.55rem), título do cartão (1.15rem) e texto. A exceção (1.45rem) é o que se procura primeiro na tela: a razão social em "Consultar CNPJ" e o emitente, o número e o valor no Visualizador DANFe.

## Layout

**Menu lateral.** As ferramentas ficam à esquerda, com ícone, agrupadas por assunto (SQL, Notas fiscais, Cadastros, Utilidades). **Ajuda** fica fixa embaixo, fora dos grupos. São 228px, ou 68px recolhido; até 1240px de janela ele fica sempre recolhido, e até 760px vira uma gaveta aberta pelo botão do cabeçalho. Uma ferramenta nova entra em `components/layout/tools.ts`.

**Cartões.** Cada área é um cartão (`components/ui/Card.module.css`), com `--gap` (14px) entre eles. Cartão não fica dentro de cartão: lá dentro, quem separa é a linha de 1px. Os parâmetros ficam à direita (330px ou 680px expandido) e, escondidos, voltam pelo botão "Mostrar parâmetros" do cabeçalho. Com pouca área útil os editores se empilham; abaixo de 1024px de janela, os parâmetros descem para o fim da página. Só as ferramentas de SQL, "Comparar listas" e "Validar XML" têm esse painel; as demais usam a largura toda. Quando precisam de poucas opções, elas vão em uma faixa acima dos editores (`components/ui/OptionsBar.tsx`).

**Tabelas.** O que vai para uma planilha aparece em grade (`components/editor/DataGrid.tsx`), com letras nas colunas, números nas linhas, cabeçalho fixo, busca e **Ampliar**; o texto continua a um clique. Números e datas ficam à direita, como no Excel. Quando o arquivo baixado é um `.xlsx`, a grade usa as cores dele: cabeçalho azul-marinho e faixas azuis. Nas demais, só os dados, porque é só isso que a cópia leva.

**Telas vazias.** Onde o resultado vai aparecer há um `EmptyState`: ícone, uma frase do que falta e, quando ajuda, um botão para começar.

**Ajuda.** Toda ferramenta tem o ícone de interrogação ao lado do nome, que abre um quadro com o que ela faz, quando usar, até três passos e o que é bom saber. A página "Ajuda" usa os mesmos textos, de `components/help/helpContent.ts`. O quadro deve caber em 768px de altura sem rolar: frases curtas, com os nomes dos campos como aparecem na tela.

## Elevation & Depth

Os cartões têm borda e uma sombra curta (`--shadow-card`), só para se soltarem do fundo. A sombra grande (`--shadow`) é de quem flutua sobre a página: a lista de atalhos, o quadro de ajuda e o menu no celular.

**Barras de rolagem.** São da aplicação, não do navegador: finas, arredondadas, em verde-azulado suave que acende ao passar o mouse, sem setas e sem trilho. As cores são `--scroll-thumb` e `--scroll-thumb-hover`; o desenho fica em `src/styles/global.css` e vale em toda área que rola.

## Shapes

Cartões com cantos de 12px, campos e botões com 8px, detalhes dentro do texto (contadores, número da linha) com 5px.

## Do's and Don'ts

### Do:

- **Do** mostrar o motivo ao lado de todo botão bloqueado.
- **Do** manter a largura do botão de copiar quando o texto muda para "Copiado".
- **Do** pôr o botão de copiar ao lado de cada dado que alguém vai levar para outro sistema, e escrever "Não informado" quando ele falta.
- **Do** usar `compact` nos botões secundários do cartão: sem espaço, eles mostram só o ícone, com o nome na dica.
- **Do** usar os ícones de `components/ui/Icon.tsx`, de traço único.

### Don't:

- **Don't** usar o degradê fora do nome, do ícone e da ação principal.
- **Don't** usar a fonte monoespaçada fora de código e dados.
