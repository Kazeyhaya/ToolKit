---
name: Formatador de SQL
description: Bancada de trabalho para transformar planilhas em SQL
colors:
  tag: "#ffd21f"
  tag-ink: "#1b1e22"
  tag-soft: "#fff3c2"
  panel: "#ffffff"
  side: "#f1f3f5"
  line: "#d3d9df"
  ink: "#1b1e22"
  muted: "#545e69"
  danger: "#b3231a"
  warning: "#8a5200"
  info: "#2d5b88"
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
    backgroundColor: "{colors.tag}"
    textColor: "{colors.tag-ink}"
    rounded: "{rounded.base}"
    padding: "4px 10px"
  tab-selected:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.tag-ink}"
    padding: "0 16px"
---

# Design System: Formatador de SQL

Os valores acima são do tema claro. A fonte de verdade, com os dois temas, é `src/styles/tokens.css`.

## Overview

**Creative North Star: "Etiqueta de gôndola"**

Trilho de aço, etiqueta amarela, tinta preta. É o objeto que liga o código do produto ao que está na prateleira, e é o que a ferramenta faz com o banco. Da gôndola vêm só a cor, a densidade e as abas encaixadas no trilho; os controles são os comuns de qualquer sistema.

## Colors

- **Amarelo etiqueta** (`--tag`): trilho do cabeçalho no tema claro, ação principal e seleção de texto. No tema escuro, o trilho é escuro e só a aba atual é amarela.
- **Aço** (`--side`, `--line`): painel de parâmetros, numeração e faixas de status.
- **Estados** (`--danger`, `--warning`, `--info`): sempre com ícone ou texto junto, nunca só a cor.

**The One Tag Rule.** Cada painel tem no máximo um botão amarelo. Opções ligadas usam `--tag-soft`, e não o amarelo cheio.

### Sintaxe

SELECT azul, INSERT verde, UPDATE laranja e DELETE vermelho, em negrito. Demais comandos em violeta, funções em magenta, tabelas em ciano e negrito, colunas em azul-aço, textos em terra, números em oliva e comentários em cinza. Tokens `--sql-*`.

## Typography

Uma família para a interface e uma monoespaçada só para código e dados. A hierarquia vem do peso (400, 600 e 700) e não de tamanhos grandes.

## Layout

A tela é dividida por linhas de 1px, sem cartões flutuantes. Os parâmetros ficam à direita (360px, 680px expandido ou 36px recolhido). Com menos de 760px de área útil, os editores se empilham; abaixo de 1024px de janela, o painel desce para o fim da página.

## Elevation & Depth

Plano. A única sombra (`--shadow`) é a da lista de atalhos, que flutua sobre a página.

## Shapes

Cantos de 4px em tudo. Áreas de trabalho têm cantos retos.

## Do's and Don'ts

### Do:

- **Do** mostrar o motivo ao lado de todo botão bloqueado.
- **Do** manter a largura do botão de copiar quando o texto muda para "Copiado".
- **Do** usar os ícones de `components/ui/Icon.tsx`, de traço único.

### Don't:

- **Don't** usar degradê, vidro ou texto colorido como decoração.
- **Don't** usar amarelo em texto sobre fundo claro: o contraste não chega a 4,5:1.
- **Don't** usar a fonte monoespaçada fora de código e dados.
