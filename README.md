# Formatador de SQL

Gera scripts SQL a partir de dados colados do Excel ou de arquivos `.txt` e `.csv`, organiza SQL já escrito e compara listas de códigos. Roda inteiro no navegador: nenhum dado colado sai do computador.

## O que ele faz

| Aba | Entrada | Saída |
| --- | --- | --- |
| **Lista para IN** | Códigos, um por linha ou separados por vírgula | `IN (...)`, `WHERE`, `AND` ou `SELECT` completo, em blocos de até 1000 códigos |
| **UPDATE por código** | Código e valor, ou código e NCM em qualquer ordem | Um `UPDATE` por linha, ou um só com `CASE` ou `JOIN` + `VALUES` |
| **Formatar SQL** | Um SQL bagunçado | O mesmo SQL organizado |
| **Comparar listas** | Duas listas de códigos | O que está só em A, só em B e em ambas |

**Validação:** códigos com letra, espaço no meio ou mais de 5 dígitos ficam fora do script, com a linha destacada. A faixa abaixo do editor mostra itens, duplicados removidos e inválidos. A área **Conferência** explica cada caso; clique no número de uma linha para ir até ela.

**UPDATE com segurança:** copiar e baixar ficam bloqueados enquanto falta o "Campo do valor". O botão **Gerar SELECT de conferência** mostra as linhas que seriam alteradas, e **Envolver em transação** abre um `BEGIN TRAN` e deixa `ROLLBACK` e `COMMIT` comentados para você escolher.

**Presets** guardam com um nome a tabela, os campos, o SET extra, o WHERE extra e o tipo do valor.

**Prefixos e sufixos** completam os nomes: com `a_` e `c_`, `produt` vira `a_produt` e `codigo` vira `c_codigo`.

**Formatar SQL** usa a biblioteca [sql-formatter](https://github.com/sql-formatter-org/sql-formatter) e confere o resultado: se algo além de espaços, quebras de linha e maiúsculas mudar, nada é gerado. Nomes de colunas, textos e comentários ficam como foram colados.

**Editores** usam o [CodeMirror](https://codemirror.net): realce de sintaxe, vários cursores, localizar e substituir (Ctrl+H), quebra de linhas e minimapa. A lista de atalhos está no cabeçalho.

Cada aba tem os próprios parâmetros, salvos no navegador junto com a última aba aberta. **Restaurar padrão** limpa os de todas as abas, e cada seção tem o seu **Restaurar**. Os presets só saem pelo botão de excluir. Os dados colados não são salvos.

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
    compare.ts          Comparação de duas listas
    presets.ts          Presets do UPDATE
    sqlHighlight.ts     Classificação do SQL para colorir
    generators/         Leitura dos dados e montagem de cada script
  components/
    ui/                 Campos, botões e painéis reutilizáveis
    layout/             Cabeçalho e tema
    editor/             Entrada dos dados e SQL gerado
      codemirror/         Configuração do editor: atalhos, tema e destaques
    compare/            Aba "Comparar listas"
    settings/           Grupos de parâmetros
    summary/            Conferência
  hooks/              Parâmetros e arrumação da tela salvos, tema e cópia
  styles/             Cores, fontes e medidas
  utils/              Arquivos, área de transferência e armazenamento
```

Cada componente tem o próprio arquivo `.module.css`, então mudar um não afeta os outros.

## Onde alterar

| Para mudar | Edite |
| --- | --- |
| Tabela, campos e demais valores padrão | `core/settings.ts` |
| Cores e fontes, inclusive as do SQL | `styles/tokens.css` (regras em `DESIGN.md`) |
| Atalhos dos editores | `components/editor/codemirror/setup.ts` |
| Textos das listas de opções | `components/settings/options.ts` |
| Ordem dos grupos de parâmetros | `components/settings/SettingsPanel.tsx` |
| Um banco de dados novo | `core/dialects.ts` |

**Novo parâmetro:** declare o tipo e o padrão em `core/settings.ts`, use-o no gerador em `core/generators/` e acrescente o campo em `components/settings/`, incluindo-o em `fields` do grupo para o **Restaurar** da seção alcançá-lo.

**Novo modo:** crie o gerador em `core/generators/`, registre-o em `core/generate.ts` e `core/modes.ts` e monte os grupos dele em `SettingsPanel.tsx`.
