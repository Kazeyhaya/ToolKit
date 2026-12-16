# Formatador de SQL

Gera scripts SQL a partir de dados colados do Excel ou de arquivos `.txt` e `.csv`, e organiza SQL já escrito. Roda inteiro no navegador: nenhum dado colado sai do computador.

## O que ele faz

| Modo | Entrada | Saída |
| --- | --- | --- |
| **Lista para IN** | Códigos, um por linha ou separados por vírgula | `IN (...)`, `WHERE`, `AND` ou `SELECT` completo |
| **UPDATE por código** | Código e valor, ou código e NCM em qualquer ordem | Um `UPDATE` por linha, ou um só com `CASE` |
| **Formatar SQL** | Um SQL bagunçado | O mesmo SQL organizado |

**Prefixos e sufixos** completam os nomes nos dois primeiros modos: com `a_` e `c_`, `produt` vira `a_produt` e `codigo` vira `c_codigo`.

**Formatar SQL** usa a biblioteca [sql-formatter](https://github.com/sql-formatter-org/sql-formatter) e confere o resultado: se algo além de espaços, quebras de linha e maiúsculas mudar, nada é gerado.

A área **Conferência** mostra totais, duplicados, conflitos e linhas que ficaram fora do script. Clique no número de uma linha para ir até ela.

Os parâmetros ficam salvos no navegador. Os dados colados, não.

## Como rodar

Requer Node.js 22 ou mais recente.

```bash
npm install
npm run dev      # desenvolvimento
npm test         # testes da geração de SQL
npm run lint     # análise do código
npm run build    # versão final em dist/
```

Para publicar, copie `dist/` para qualquer servidor de arquivos estáticos.

## Estrutura

```
src/
  core/               Regras de SQL, sem nada de tela
    settings.ts         Parâmetros e valores padrão
    dialects.ts         Diferenças entre bancos de dados
    modes.ts            Modos e textos da área de entrada
    naming.ts           Prefixos e sufixos de tabelas e colunas
    sql.ts              Aspas, zeros, nomes e condição IN
    generate.ts         Ponto de entrada: texto + parâmetros = SQL
    generators/         Leitura dos dados e montagem de cada script
  components/
    ui/                 Campos, botões e painéis reutilizáveis
    layout/             Cabeçalho e tema
    editor/             Entrada dos dados e SQL gerado
    settings/           Grupos de parâmetros
    summary/            Conferência
  hooks/              Parâmetros salvos, tema e cópia
  styles/             Cores, fontes e medidas
  utils/              Arquivos, área de transferência e armazenamento
```

Cada componente tem o próprio arquivo `.module.css`, então mudar um não afeta os outros.

## Onde alterar

| Para mudar | Edite |
| --- | --- |
| Tabela, campos e demais valores padrão | `core/settings.ts` |
| Cores e fontes | `styles/tokens.css` |
| Textos das listas de opções | `components/settings/options.ts` |
| Ordem dos grupos de parâmetros | `components/settings/SettingsPanel.tsx` |
| Um banco de dados novo | `core/dialects.ts` |

**Novo parâmetro:** declare o tipo e o padrão em `core/settings.ts`, use-o no gerador em `core/generators/` e acrescente o campo em `components/settings/`.

**Novo modo:** crie o gerador em `core/generators/`, registre-o em `core/generate.ts` e `core/modes.ts` e monte os grupos dele em `SettingsPanel.tsx`.
