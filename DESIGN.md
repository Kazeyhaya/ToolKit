---
name: ToolKit
description: Bancada de trabalho para gerar SQL e conferir notas fiscais
colors:
  accent: "#0e6b73"
  accent-ink: "#ffffff"
  accent-soft: "#dceff0"
  brand-end: "#3f51c4"
  header: "#e8eef3"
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
  base: "4px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.base}"
    padding: "4px 10px"
  tab-selected:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    padding: "0 16px"
---

# Design System: ToolKit

Os valores acima são do tema claro. A fonte de verdade, com os dois temas, é `src/styles/tokens.css`.

## Overview

**Creative North Star: "Bancada de trabalho"**

Uma tela densa e calma, em que os dados e o SQL chamam mais atenção que a interface. O verde-azulado com azul é a identidade da ferramenta, escolhida por quem a usa: não trocar a paleta sem pedido explícito.

## Colors

- **Verde-azulado** (`--accent`): aba atual, foco, caixas marcadas e seleção de texto.
- **Degradê da marca** (`--brand`, de verde-azulado a azul): só no nome da ferramenta, no ícone e na ação principal.
- **Cinza-azulado** (`--rail`, `--side`, `--line`): cabeçalho, painel de parâmetros, numeração e faixas de status.
- **Estados** (`--danger`, `--warning`, `--info`, `--success`): sempre com ícone ou texto junto, nunca só a cor.

**The One Action Rule.** Cada painel tem no máximo um botão com o degradê. Opções ligadas usam `--accent-soft`.

**Exceção: Visualizador DANFe.** É sempre azul-marinho, nos dois temas, a pedido de quem usa, para não ser confundido com o documento impresso. As cores ficam em `components/nfe/DanfeViewer.module.css`, que troca os tokens só ali dentro.

### Sintaxe

SELECT azul, INSERT verde, UPDATE laranja e DELETE vermelho, em negrito. Demais comandos em violeta, funções em magenta, tabelas em ciano e negrito, colunas em azul-aço, textos em terra, números em oliva e comentários em cinza. Tokens `--sql-*`. No XML, tags em azul e atributos em magenta (`--xml-*`).

## Typography

Uma família para a interface e uma monoespaçada só para código e dados. A hierarquia vem do peso (400, 600 e 700) e não de tamanhos grandes. A exceção é a razão social em "Consultar CNPJ" (1.45rem), que é o resultado da tela.

## Layout

A tela é dividida por linhas de 1px, sem cartões flutuantes. Os parâmetros ficam à direita (360px, 680px expandido ou 36px recolhido). Com menos de 760px de área útil, os editores se empilham; abaixo de 1024px de janela, o painel desce para o fim da página. "Consultar CNPJ" e "NF-e Toolkit" não têm parâmetros e usam a largura toda: campo no alto e dados em seções separadas pelas mesmas linhas de 1px. As divisões de uma aba usam a versão discreta das abas, sublinhada.

## Elevation & Depth

Plano. A única sombra (`--shadow`) é a da lista de atalhos, que flutua sobre a página.

## Shapes

Cantos de 4px em tudo. Áreas de trabalho têm cantos retos.

## Do's and Don'ts

### Do:

- **Do** mostrar o motivo ao lado de todo botão bloqueado.
- **Do** manter a largura do botão de copiar quando o texto muda para "Copiado".
- **Do** pôr o botão de copiar ao lado de cada dado que alguém vai levar para outro sistema, e escrever "Não informado" quando ele falta.
- **Do** usar os ícones de `components/ui/Icon.tsx`, de traço único.

### Don't:

- **Don't** usar o degradê fora do nome, do ícone e da ação principal.
- **Don't** usar a fonte monoespaçada fora de código e dados.
