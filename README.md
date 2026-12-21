# ToolKit

Monta consultas SQL em um formulário, gera scripts a partir de dados colados do Excel ou de arquivos `.txt` e `.csv`, organiza SQL já escrito, transforma SQL em fórmula do Excel e fórmula em SQL, compara listas de códigos, valida XML de nota fiscal, analisa chaves de acesso, consulta empresas pelo CNPJ, confere CPF e CNPJ, gera dados de teste, organiza JSON e CSV, limpa e converte textos e calcula datas. Roda inteiro no navegador: nada do que é colado sai do computador, com uma exceção. Em **Consultar CNPJ**, o CNPJ digitado é enviado à CNPJá.

## O que ele faz

| Ferramenta | Entrada | Saída |
| --- | --- | --- |
| **Gerar SQL** | O comando, a tabela, as colunas e as condições | `SELECT` com `TRIM`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY` e limite, ou `UPDATE`, `INSERT` e `DELETE` |
| **Lista para IN** | Códigos, um por linha ou separados por vírgula | `IN (...)`, `WHERE`, `AND` ou `SELECT` completo, em blocos de até 1000 códigos |
| **UPDATE por código** | Código e valor, ou código e NCM em qualquer ordem | Um `UPDATE` por linha, ou um só com `CASE` ou `JOIN` + `VALUES` |
| **Modelos de script** | O script e os poucos campos dele | Trocar NCM, copiar colunas de um produto modelo, completar zeros, tirar espaços, achar repetidos ou linhas sem correspondência |
| **Formatar SQL** | Um SQL bagunçado | O mesmo SQL organizado |
| **Comparar SQL** | Duas versões de um SQL | As linhas que só estão em uma ou na outra, sem contar espaços e maiúsculas |
| **SQL e Excel** | O comando SQL de uma linha, ou uma fórmula do Excel | A fórmula que gera um comando por linha da planilha, ou o SQL que a fórmula gera |
| **Comparar listas** | Duas listas de códigos, ou uma tabela da planilha | O que está só em A, só em B e em ambas, ou as linhas em que duas colunas divergem |
| **Validar XML** | XML de NF-e, NFC-e ou lote | O XML indentado e editável, a lista de erros com a linha de cada um e a análise em tela cheia, com busca |
| **NF-e Toolkit** | Uma chave de acesso, várias chaves, o XML de **Validar XML** ou um cStat | A chave explicada, a lista de chaves normalizadas, a visualização da nota ou o texto oficial da rejeição |
| **Consultar NCM** | Um código, uma descrição ou uma coluna de NCMs | Os NCMs da tabela vigente, ou a lista conferida |
| **Calcular impostos** | Os valores e as alíquotas de um item, ou o XML com um valor mudado | ICMS, ST, FCP, IPI, PIS, COFINS, IBS e CBS, campo a campo, em 2026 e 2027; ou a nota recalculada, com o antes e o depois |
| **Consultar CNPJ** | O CNPJ da empresa | Situação, endereço, contatos, sócios e CNAEs, com botão de copiar |
| **Validar documentos** | Uma lista de CPF, CNPJ, Inscrição Estadual ou código de barras | A situação de cada um, com o motivo do erro |
| **Dados de teste** | O tipo, a quantidade e o estado | Pessoas, empresas, produtos, NCM, EAN, Inscrição Estadual, CPF ou CNPJ, em lista para o Excel ou `INSERT` |
| **Formatar JSON** | Um JSON | O JSON organizado ou em uma linha, o erro com a linha, uma tabela para o Excel ou um CSV |
| **Formatar CSV** | Um CSV com qualquer separador | Uma planilha `.xlsx` formatada, o CSV com outro separador ou um JSON, e as linhas com colunas erradas |
| **Versões** | Nada | A última versão de cada sistema e o link para baixar ou abrir (só no servidor da empresa) |
| **Textos e códigos** | Um texto, uma coluna da planilha ou um código | O texto limpo, o conteúdo do Base64 ou da URL, o hash, ou se um texto gera um hash |
| **Calcular datas** | Duas datas, ou uma data e um prazo | Dias corridos e úteis, ou a data final |

**Ajuda:** o ícone de interrogação ao lado do nome explica a ferramenta aberta. A página **Ajuda**, no fim do menu, mostra o que o site todo faz.

**Validação:** códigos com letra, espaço no meio ou mais de 5 dígitos ficam fora do script, com a linha destacada. A faixa abaixo do editor mostra itens, duplicados removidos e inválidos. A área **Conferência** explica cada caso; clique no número de uma linha para ir até ela, ou no título para recolher a área, que continua mostrando o total de erros.

**Gerar SQL** monta o comando enquanto o formulário é preenchido. No alto, escolha `SELECT`, `UPDATE`, `INSERT` ou `DELETE`; a tabela e as condições continuam ao trocar, para conferir com `SELECT` e depois alterar. O que ele decide sozinho:

- **Tipo do valor:** **Texto** sai entre aspas, **Número** sem aspas (`10,5` vira `10.5`), **Código** completa os zeros à esquerda conforme os parâmetros, **Data** usa o formato do banco e **Coluna** sai como foi digitada, para comparar com outra coluna ou função. Letra em um campo de número bloqueia a cópia.
- **TRIM:** vale por coluna, nas condições também. A coluna mantém o nome (`TRIM(c_descri) AS c_descri`). No SQL Server sai `LTRIM(RTRIM())`, porque `TRIM` só existe a partir de 2017.
- **Agrupamento:** com soma ou contagem, as outras colunas entram no `GROUP BY` da forma como aparecem, com `TRIM` se for o caso. No `HAVING`, o apelido é trocado pela conta.
- **E com OU:** os parênteses ficam escritos, e a tela pergunta qual ligação é avaliada primeiro.
- **LIKE:** `%` e `_` digitados no valor são procurados como texto, com `ESCAPE`.
- **Limite:** `LIMIT`, `TOP` ou `FETCH`, conforme o banco.
- **UPDATE e INSERT:** cada coluna recebe um valor com o mesmo tipo das condições, mais **Expressão** (`n_estoque + 1`) e **Nulo**. Texto em branco grava `''`. Coluna repetida bloqueia a cópia.
- **Segurança:** `UPDATE` e `DELETE` sem `WHERE` ficam bloqueados até marcar **Alterar todas as linhas** ou **Apagar todas as linhas**. **SELECT de conferência** põe antes um `SELECT` com o mesmo `WHERE`, e **Dentro de uma transação** abre a transação e deixa `ROLLBACK` e `COMMIT` comentados no fim.

Prefixos, sufixos e delimitadores valem só para nomes; uma expressão, como `n_preco * 2`, sai como foi escrita. Não há campo próprio para `JOIN`: escreva-o no campo **Tabela**.

**Executar**, no **Gerar SQL**, só aparece no servidor da empresa, onde o serviço do banco está instalado (`server/`, instruções em `server/README.md`). O resultado vem em grade, com **Baixar .xlsx** e **Copiar tabela**. O serviço roda cada comando em uma transação somente leitura, um comando por vez, com limite de linhas e de tempo, e usa um usuário do banco que só tem permissão de leitura. A senha fica no servidor: nem o site nem o GitHub a conhecem. No `UPDATE` e no `DELETE`, ele roda só o `SELECT` de conferência e mostra as linhas que seriam alteradas ou apagadas; o `INSERT` não tem **Executar**. Na Vercel e no `npm run dev`, o botão não aparece.

**Sugestões do banco:** no servidor da empresa, os campos de tabela e de coluna do **Gerar SQL** sugerem os nomes do banco de teste, e a **Conferência** avisa quando uma tabela ou coluna não existe ("Você quis dizer…"), quando um número vai para uma coluna de texto, ou quando o tamanho do código não bate com o da coluna. A lista vem de `/api/schema` e fica guardada no serviço por 10 minutos.

**Modelos de script** são os scripts que a equipe repete: trocar um NCM que deixou de existir, gravar o mesmo NCM em uma lista de produtos, copiar colunas de um produto modelo (a tributação, por exemplo) para os códigos colados ou para todos de um NCM, completar zeros à esquerda, tirar espaços das pontas, achar valores repetidos e achar linhas que apontam para um código que não existe. Os que alteram dados vêm com o `SELECT` de conferência e a transação, e **Copiar a tabela antes** cria uma cópia com a data no nome (`a_produt_copia_20261221`). Cada banco recebe a sua forma: o `UPDATE` com o modelo usa `FROM` no PostgreSQL, `JOIN` no MySQL e no SQL Server, e subconsulta nos outros. O banco, os zeros e os prefixos seguem os **Parâmetros**.

**UPDATE com segurança:** copiar e baixar ficam bloqueados enquanto falta o "Campo do valor". O botão **Gerar SELECT de conferência** mostra as linhas que seriam alteradas, e **Envolver em transação** abre um `BEGIN TRAN` e deixa `ROLLBACK` e `COMMIT` comentados para você escolher.

**Presets** guardam com um nome a tabela, os campos, o SET extra, o WHERE extra e o tipo do valor.

**Zeros à esquerda:** **Completar** leva o código até o tamanho definido (`987` vira `00987`) e **Adicionar** põe sempre a mesma quantidade na frente (`987` vira `00000987`). O padrão é completar até 5 dígitos. Vale em **Lista para IN**, **UPDATE por código** e **SQL e Excel**.

**Prefixos e sufixos** completam os nomes: com `a_` e `c_`, `produt` vira `a_produt` e `codigo` vira `c_codigo`.

**Formatar SQL** usa a biblioteca [sql-formatter](https://github.com/sql-formatter-org/sql-formatter) e confere o resultado: se algo além de espaços, quebras de linha e maiúsculas mudar, nada é gerado. Nomes de colunas, textos e comentários ficam como foram colados.

**Comparar SQL** organiza os dois SQLs do mesmo jeito antes de comparar, então espaços, quebras de linha e, se quiser, maiúsculas não contam. **Só as mudanças** esconde os trechos iguais.

**SQL e Excel** decide a direção pelo texto colado: o que começa com `=` é fórmula, o resto é SQL.

- **SQL para fórmula:** cada valor do comando ganha uma coluna (`C`) ou uma célula exata (`C4`, ou `$C$4` para não mudar ao arrastar) e um tratamento (texto, completar com zeros, adicionar zeros, número ou data). Só com a coluna, vale a linha dos parâmetros; em branco, o valor fica fixo. O código do produto (`c_codprod`, ou `c_codigo` na tabela de produtos) é completado até 5 dígitos, tamanho que pode ser mudado nos parâmetros, e o NCM até 8. Também dá para escrever a célula no próprio SQL, como `'{E}'`. Cole a fórmula na linha indicada e arraste para baixo. Nos parâmetros ficam o idioma das funções, o separador, a linha e o que fazer com apóstrofos: **Manter** grava `d'água` corretamente, **Remover** apaga o apóstrofo.
- **Intervalo para IN:** escreva `A1:A100` em um valor de `IN (...)`, e a fórmula junta todas as células em um comando só, com aspas simples, vírgulas e zeros à esquerda. As células vazias ficam de fora. Em `WHERE c_codigo = '7349'`, o `=` vira `IN`. Cole a fórmula em uma célula fora do intervalo; não precisa arrastar. Usa `TEXTJOIN` (`UNIRTEXTO`), do Excel 2019 ou mais novo. O resultado cabe em uma célula, que aceita 32.767 caracteres: cerca de 4.000 códigos de 5 dígitos. Ao passar disso, a **Conferência** avisa.
- **Fórmula para SQL:** o comando sai organizado, com cada célula entre chaves (`{E4}`). Preencha valores de exemplo para ver o SQL final. Entende funções em inglês e em português; função desconhecida é apontada, sem resultado inventado.
- **Banco de dados**, nas duas direções: adapta o comando ao banco escolhido e conta em **Conferência** o que mudou. Troca `TOP`, `LIMIT` e `FETCH FIRST`; `ISNULL`, `IFNULL` e `NVL`; `GETDATE()`, `NOW()` e `SYSDATE`; nomes entre colchetes ou crases; e datas em campos com nome de data. Na fórmula, também ajusta as datas e barras invertidas que vêm da planilha e o ponto e vírgula no fim. O que não tem troca segura, como `DATEADD` ou textos unidos com `+`, fica como está e vira aviso. Com **Padrão SQL**, o comando fica como foi escrito.
- **Formatação do SQL:** na fórmula, o comando fica em uma linha só, então valem as maiúsculas de palavras-chave e funções.

**Validar XML** confere três coisas, nesta ordem:

1. Se o XML está bem escrito. Vale para qualquer XML.
2. O esquema oficial da NF-e e da NFC-e 4.00 (pacote 010i v1.02, de 07/12/2026), com a biblioteca [libxml2-wasm](https://github.com/jameslan/libxml2-wasm).
3. As regras da SEFAZ que só dependem do XML: chave de acesso, CNPJ e CPF, UF, CFOP, códigos de barras, cálculos dos itens e totais.

Cadastro, NCM vigente, regras de IBS e CBS, regras próprias de cada UF e a validade da assinatura **não** são conferidos: passar aqui não garante a autorização. Eventos (cancelamento, carta de correção) e outros documentos, como CT-e, só têm a escrita conferida. Indentar um XML assinado invalida a assinatura, então envie sempre o arquivo original.

**Analisar** abre o XML inteiro em tela cheia, com a mensagem de cada erro e ponto de atenção logo abaixo da linha. Ao lado ficam a lista da Conferência e os resultados da busca, que procura em tudo, só nos nomes dos campos ou só nos valores, sem diferenciar maiúsculas. Cada resultado mostra a linha e onde o campo fica na nota (`infNFe › det 3 › prod › vOutro`). **Ir para a linha** leva direto ao número digitado. Enter vai ao próximo resultado, Shift+Enter ao anterior, e Ctrl+F volta à busca.

O XML formatado pode ser alterado, nele ou na análise. O XML original recebe a mesma alteração e a conferência roda de novo enquanto você digita. O texto fica como foi digitado até você clicar em **Formatar**. Alterar uma nota assinada invalida a assinatura.

Cada rejeição tem um link para a [base de conhecimento](https://www.nextcompany.com.br/base-wcompany/categoria/rejeicoes-nf-e/): **Como resolver** abre o artigo daquele número e **Procurar na base** abre a busca, quando ainda não há artigo. Isso vale também para a rejeição gravada no retorno da SEFAZ (`cStat`). Só o número vai no endereço, nada da nota. Quando publicar artigos novos, rode `npm run rejeicoes` para atualizar a lista.

**NF-e Toolkit** reúne quatro ferramentas, todas no navegador:

- **Analisador de chave:** separa os 44 dígitos e explica UF, data, emitente, modelo, série, número, tipo de emissão e dígito verificador. Aceita também o XML da nota, colado ou aberto de um arquivo, e já mostra a chave do XML que estiver em **Validar XML**. Diferencia formato incorreto, dígito verificador incorreto e componente inválido ou desconhecido.
- **Formatador de chave:** acha as chaves em qualquer texto, mesmo quebradas em linhas ou grudadas, e devolve uma por linha. Nada é completado nem corrigido: chave incompleta fica fora do resultado, com a linha apontada.
- **Visualizador DANFe:** mostra o XML de **Validar XML** em um formato parecido com o do DANFE: no topo, o emitente, o número, o valor, a chave e a situação; embaixo, as seções da nota e cada produto com a conta dos impostos dele. **Não é um DANFE:** não tem validade fiscal, não imprime nem exporta. Campo que não está no XML aparece como "Não informado".
- **Rejeições:** o texto oficial de cada `cStat`, pelo número, por palavras ou colando a mensagem inteira da SEFAZ. São 1.140 códigos do MOC 7.0 e das Notas Técnicas vigentes no Portal Nacional da NF-e, conferidos em 21/12/2026 (`core/xml/cstat.json`). Quando a SEFAZ usa o mesmo número em outro serviço, como eventos ou Distribuição DF-e, os outros textos aparecem embaixo. Códigos riscados na nota técnica mais recente vêm com um aviso.

Os 12 primeiros caracteres do CNPJ dentro da chave podem ser letras, como no esquema oficial. Em **Validar XML**, a área **Chave de acesso** compara a chave com os dados da nota e abre as duas telas.

**Comparar listas** tem duas abas. **Duas listas** mostra o que falta em cada uma. **Colunas da planilha** confere se uma coluna se repete sempre com outra, como o NCM com o cClassTrib: quando o mesmo NCM aparece com dois valores, mostra cada valor, quantas vezes ele aparece e em que linhas. As duas colunas são escolhidas na tela. Também gera a fórmula que faz essa conferência na planilha, sem `LET` nem `FILTER`, para funcionar no Excel 2019. **Ignorar zeros à esquerda** trata `389` e `00389`, e `0201.30.00` e `02013000`, como o mesmo código.

**Versões** lê uma planilha do Google aberta a "Qualquer pessoa com o link". O link entra só no build do servidor da empresa, pela variável `VITE_RELEASES_URL` (ou o arquivo `.env.production.local`, que não vai para o GitHub); sem ele, a ferramenta não aparece no menu. A primeira linha tem os nomes das colunas, em qualquer ordem, e colunas vazias no meio são ignoradas: **Sistema** e **Versão** são obrigatórias; **Atualizado em** e **Link** (ou **Download**), opcionais. Deixe a coluna da versão como texto simples, para `2.7.2` não virar data. Quem tem o link lê a planilha: não coloque senhas nela. Só links `http` e `https`, sem senha, viram botão: **Baixar** para instaladores e arquivos (Mega, Google Drive, `.exe`, `.zip`), **Abrir** para sistemas web. Um endereço com `*`, que muda por cliente, aparece como texto. Os ícones ficam em `components/releases/icons`, ligados ao nome do sistema em `systemIcons.ts`; sistema sem ícone mostra as iniciais.

**Consultar CNPJ** usa a [API pública da CNPJá](https://cnpja.com/docs/api/public-access), sem chave nem cadastro, com limite de 5 consultas por segundo em cada IP. Aceita o CNPJ com ou sem pontuação, no meio de um texto, alfanumérico ou sem os zeros que o Excel apaga, e confere os dígitos antes de enviar. Empresa baixada, inapta ou em recuperação judicial aparece com um aviso no alto. Inscrição estadual, Simples Nacional e Suframa exigem uma chave paga e não são mostrados. As últimas consultas somem ao fechar a página.

**Validar documentos** confere os dígitos de CPF e CNPJ, inclusive o CNPJ com letras, e completa os zeros que o Excel apaga. Só confere o número: não diz se o documento existe na Receita.

- **Inscrição Estadual:** a regra de cada um dos 27 estados, com tamanho, começo e dígitos. A UF pode vir em outra coluna da mesma linha; sem ela, vale o campo **Estado**, e sem nenhum dos dois a tela diz em que estados o número é válido. `ISENTO` é aceito.
- **Código de barras (EAN/GTIN):** GTIN-8, 12, 13 e 14. Aponta o número que o Excel transformou em `7,89E+12`, mostra quando é do Brasil (789 e 790) e avisa que o prefixo 2 é de uso interno da loja: na NF-e vai `SEM GTIN`.

**Dados de teste** são sorteados. Os documentos passam na validação, mas um número pode coincidir com um real: use só em ambiente de teste. Os e-mails usam `example.com`, que não pertence a ninguém. No `INSERT`, a tabela e o nome de cada coluna são editáveis, um conjunto para cada tipo de dado, e ficam salvos no navegador; coluna com o nome em branco fica fora do comando. Os produtos são inventados, sem marcas, e cada um tem um grupo (bebidas, alimentos, autopeças, construção e outros), que também serve de filtro. São cerca de 600, entre tamanhos, sabores e embalagens, e nenhum se repete até a lista acabar. Os NCMs existem na tabela oficial do Siscomex de 17/12/2026 (`core/documents/products.ts`). Cada produto tem um EAN válido que começa com 789, e cada empresa uma Inscrição Estadual válida para o estado do endereço. As colunas `grupo`, `ean` e `inscricao_estadual` ficam fora do `INSERT` até ganharem um nome, porque no sistema o grupo costuma ser um código e os outros campos chegaram depois. **Copiar só** copia uma coluna da lista, um valor por linha, sem o cabeçalho.

**Formatar JSON** usa um leitor próprio, e não o do navegador: números longos não são arredondados, campos repetidos não somem e o erro vem em português, com a linha, a coluna e o trecho. Só o primeiro erro é mostrado, porque os seguintes costumam ser consequência dele. Um JSON guardado dentro de um texto, com `\"` no lugar das aspas, é aberto sozinho. Na tabela, objeto dentro de objeto vira coluna (`cliente.nome`), e listas de mesmo caminho, como os itens de cada pedido, viram uma só. A área **Conferência** diz quais colunas precisam estar no formato Texto antes de colar no Excel.

**Formatar CSV** descobre o separador (`;`, `,`, Tab ou `|`) e entende células entre aspas, inclusive com quebra de linha. Linha com colunas faltando ou sobrando é apontada, mas continua no resultado: nada é apagado em silêncio. Os valores ficam como texto; **Números sem aspas**, no JSON, só converte uma coluna quando todos os valores dela são números sem zeros à esquerda. O `.csv` baixado leva a marca de UTF-8, para o Excel mostrar os acentos. Em **Formatar JSON**, **Dados de teste** e **Validar documentos**, as tabelas são copiadas com Tab, para colar no Excel, e baixadas como `.csv` com ponto e vírgula. Para ir de JSON a CSV, use **Formatar JSON**.

**Tabelas em grade:** o que vai para o Excel aparece como na planilha, com letras nas colunas, números nas linhas e cabeçalho fixo, em **Formatar CSV**, **Formatar JSON**, **Dados de teste**, **Validar documentos** e **Comparar listas**. **Procurar** mostra só as linhas com o texto, sem mudar o que é copiado ou baixado. **Ampliar** usa a janela inteira, e o botão ao lado troca a grade pelo texto. Em **Formatar CSV**, números e datas aparecem no formato do `.xlsx`.

**Baixar .xlsx**, em **Formatar CSV**, transforma o arquivo em planilha: abra o `.csv` exportado pelo DBeaver e clique no botão. A planilha vem como tabela do Excel, com filtro, cabeçalho fixo e larguras ajustadas, e leva o nome do arquivo aberto. Uma coluna só vira número ou data quando todas as células dela são; colunas com zero à esquerda, mais de 15 dígitos ou nome de código (`c_codigo`, NCM, CNPJ, CFOP) ficam como texto. Quando `1.234` pode ser mil ou um e pouco, e as outras colunas não esclarecem, a coluna fica como texto e a **Conferência** avisa: escolha o decimal em **Números e datas**. Datas são lidas em `AAAA-MM-DD` e `DD/MM/AAAA`, com ou sem hora. O arquivo é montado no navegador, sem biblioteca externa.

**Textos e códigos** tem duas telas. **Limpar texto** tira espaços, acentos, repetidos e quebras de linha e aponta as linhas que passam do tamanho do campo. **Codificar e decodificar** faz Base64, URL e hashes MD5, SHA-1 e SHA-256. O Base64 do `docZip` da SEFAZ já sai descompactado, e quando o conteúdo é um arquivo, como PDF ou imagem, aparece o botão para baixar. Hash não dá para reverter — é via de mão única —, então **Conferir hash** calcula o hash do texto colado e diz se ele bate com o hash informado.

**Consultar NCM** procura na tabela vigente do Siscomex (`public/ncm.json`), pelo começo do código ou por palavras em qualquer ordem, e confere uma coluna de NCMs colada: aponta o código que não existe, o que é só um grupo (`0201`) e o que perdeu o zero no Excel. Para baixar a tabela nova, rode `npm run ncm`.

**Calcular impostos** tem duas abas. **Um item** mostra cada campo do XML de um item com a conta que o gerou, para comparar com a nota. Cada valor é arredondado a 2 casas antes de entrar no seguinte, como a SEFAZ confere, e ela aceita diferença de até R$ 0,01. O que vale:

- **IPI:** sobre o valor da operação (produtos, frete, seguro e outras, menos o desconto).
- **ICMS:** a mesma base, com o IPI somado quando é consumidor final ou uso e consumo, e a redução de base. O FCP usa a base do ICMS.
- **ST:** base com o IPI e a MVA, menos o ICMS próprio. **Ajustar a MVA** aplica `(1 + MVA) × (1 − alíquota da nota) ÷ (1 − alíquota interna) − 1`, a fórmula das legislações estaduais. O FCP da ST desconta o FCP próprio.
- **PIS e COFINS:** sem o IPI e, pelo Tema 69 do STF, sem o ICMS destacado.
- **IBS e CBS:** alíquotas de teste de 2026 (0,1% e 0,9%). A base tira ICMS, FCP, PIS e COFINS, pela fórmula que a NT 2025.002 v1.32 publicava; a NT 2026.008 retirou essa regra, e hoje a SEFAZ não confere a base. Em 2026, eles não somam no total da nota.
- **2026 ou 2027:** em 2027, o IBS fica em 0,05% + 0,05%, a CBS em 10,4% (a referência de 10,5% aprovada no Senado menos 0,1 ponto: confira a resolução publicada), o PIS e a COFINS acabam e o IPI zera, menos na Zona Franca de Manaus. O vItem passa a somar o IBS e a CBS. A tabela **2026 × 2027** mostra o mesmo item nos dois anos, com a diferença.

**Recalcular a nota** usa o XML de **Validar XML**. Mude a quantidade, o valor unitário, o desconto, o frete, o seguro, as outras despesas ou a alíquota do ICMS ou do IPI de um item, e o item, os totais (`ICMSTot` e `IBSCBSTot`), o pagamento e a fatura acompanham. Cada valor segue a conta que o próprio XML já fazia: se o PIS era calculado sem o ICMS na base, continua assim. Quando nenhuma conta conhecida explica um valor, ele muda na mesma proporção, e a **Conferência** avisa. Com vários pagamentos, a diferença vai para o último. O XML novo muda só os números; o resto fica como veio, e **Conferir em Validar XML** o leva para a conferência completa. Mudar o XML invalida a assinatura, e uma nota autorizada não pode mudar: o sistema precisa emitir a nota de novo com os valores certos.

**Calcular datas** conta dias úteis de segunda a sexta, sem descontar feriados.

**Editores** usam o [CodeMirror](https://codemirror.net): realce de sintaxe, vários cursores, localizar e substituir (Ctrl+H), quebra de linhas e minimapa. A lista de atalhos está no cabeçalho.

Cada ferramenta tem os próprios parâmetros, salvos no navegador junto com a última aberta. **Restaurar padrão** limpa os de todas as ferramentas, e cada seção tem o seu **Restaurar**. Os presets só saem pelo botão de excluir. Os dados colados não são salvos. O banco de dados começa em PostgreSQL.

## Como rodar

Requer Node.js 22 ou mais recente.

```bash
npm install
npm run dev      # desenvolvimento
npm test         # testes da geração de SQL
npm run lint     # análise do código
npm run build    # versão final em dist/
npm run build:api # serviço do banco em dist-server/toolkit-api.mjs
npm run rejeicoes # atualiza os links dos artigos de rejeição
npm run ncm      # baixa a tabela de NCM vigente do Siscomex para public/ncm.json
```

Para publicar, copie `dist/` para qualquer servidor de arquivos estáticos. No servidor da empresa, com o serviço do banco e a ferramenta Versões, siga `server/README.md`.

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
    xml/                Leitura, formatação e conferência de XML
      nfeRules.ts         Regras da SEFAZ
      nfeSchema.ts        Validador do esquema, baixado só quando é usado
      schemas/            Esquemas oficiais (.xsd), sem alteração
    select/             Montagem do SELECT, UPDATE, INSERT e DELETE a partir do formulário
    templates/          Modelos de script
    diff/               Diferença linha a linha entre dois SQLs
    ncm/                Busca e conferência na tabela de NCM
    taxes/              Contas dos impostos de um item
    excel/              Leitura e montagem de fórmulas do Excel
    cnpj/               Leitura do CNPJ, consulta à CNPJá e dados da empresa
    nfe/                Chave de acesso, comparação com o XML, dados do DANFE e o recálculo da nota
    documents/          Conferência de CPF, CNPJ, Inscrição Estadual e EAN em lista, e dados de teste
    json/               Leitura, formatação e tabela de JSON
    csv/                Leitura e conversão de CSV, e o tipo de cada coluna
    xlsx/               Escrita da planilha do Excel
    columns/            Conferência entre duas colunas e a fórmula dela
    table.ts            Escrita de tabelas para o Excel e em CSV
    grid.ts             Dados, busca e larguras da visualização em grade
    texts/              Limpeza de texto, Base64, URL e hashes
    dates/              Contas com datas
    releases/           Leitura da planilha de versões
    database/           Resultado do banco em grade, planilha e mensagem de erro, e a conferência dos nomes
    generators/         Leitura dos dados e montagem de cada script
  components/
    ui/                 Campos, botões e painéis reutilizáveis
    layout/             Menu lateral, cabeçalho e tema
      tools.ts            Ferramentas do menu: uma nova entra aqui
    editor/             Entrada dos dados e SQL gerado
      codemirror/         Configuração do editor: atalhos, tema e destaques
    compare/            "Comparar listas", com as abas de listas e de colunas
    select/             "Gerar SQL"
    templates/          "Modelos de script"
    diff/               "Comparar SQL"
    ncm/                "Consultar NCM"
    taxes/              "Calcular impostos"
    excel/              "SQL e Excel"
    xml/                "Validar XML"
    nfe/                "NF-e Toolkit", com a aba "Rejeições", e área "Chave de acesso"
    cnpj/               "Consultar CNPJ"
    data/               "Validar documentos" e "Dados de teste"
    json/               "Formatar JSON"
    csv/                "Formatar CSV"
    texts/              "Textos e códigos"
    dates/              "Calcular datas"
    releases/           "Versões" e os ícones dos sistemas
    help/               Ícone de ajuda e página "Ajuda"
      helpContent.ts      Textos da ajuda de todas as ferramentas
    settings/           Grupos de parâmetros
    summary/            Conferência
  hooks/              Parâmetros e arrumação da tela salvos, tema e cópia
  styles/             Cores, fontes e medidas
  utils/              Arquivos, área de transferência e armazenamento
server/               Serviço do banco, que roda no servidor da empresa (sem dependências)
  protocol.ts           Mensagens do protocolo do PostgreSQL
  scram.ts              Senha SCRAM-SHA-256
  postgres.ts           Conexão e consulta somente leitura
  schema.ts             Tabelas e colunas do banco, para as sugestões
  api.ts                Rotas /api/status, /api/query e /api/schema
  main.ts               Configuração pelas variáveis de ambiente
```

Cada componente tem o próprio arquivo `.module.css`, então mudar um não afeta os outros.

## Onde alterar

| Para mudar | Edite |
| --- | --- |
| Tabela, campos e demais valores padrão | `core/settings.ts` |
| Cores e fontes, inclusive as do SQL | `styles/tokens.css` (regras em `DESIGN.md`) |
| Atalhos dos editores | `components/editor/codemirror/setup.ts` |
| Textos da ajuda | `components/help/helpContent.ts` |
| Textos das listas de opções | `components/settings/options.ts` |
| Ordem dos grupos de parâmetros | `components/settings/SettingsPanel.tsx` |
| Um banco de dados novo | `core/dialects.ts` |
| Uma regra da NF-e | `core/xml/nfeRules.ts` |
| Os textos dos cStat | `core/xml/cstat.json` |
| Os modelos de script | `core/templates/templates.ts` |
| As contas da calculadora de impostos | `core/taxes/calculate.ts` |
| O recálculo da nota | `core/nfe/recalculate.ts` |
| As regras de Inscrição Estadual | `core/documents/ie.ts` |
| Os campos da visualização do DANFE | `core/nfe/danfe.ts` e `core/nfe/itemTaxes.ts` |
| As comparações e os tipos de valor do SELECT | `core/select/options.ts`, `core/select/conditions.ts` e `components/select/labels.ts` |
| As funções do Excel que a ferramenta entende | `core/excel/functions.ts` e `core/excel/evaluate.ts` |
| As tabelas da chave de acesso | `core/nfe/accessKey.ts` |
| Os dados mostrados de uma empresa | `core/cnpj/company.ts` |
| As mensagens de erro do banco em português | `server/postgres.ts` (`ERRORS`) |
| O limite de linhas e de tempo do Executar | `TOOLKIT_MAX_ROWS` e `TOOLKIT_TIMEOUT` no servidor (`server/README.md`) |
| O esquema da NF-e, quando sair um pacote novo | Os arquivos de `core/xml/schemas/` (link em `core/xml/nfeSchema.ts`) |

**Novo parâmetro:** declare o tipo e o padrão em `core/settings.ts`, use-o no gerador em `core/generators/` e acrescente o campo em `components/settings/`, incluindo-o em `fields` do grupo para o **Restaurar** da seção alcançá-lo.

**Novo modo:** crie o gerador em `core/generators/`, registre-o em `core/generate.ts` e `core/modes.ts` e monte os grupos dele em `SettingsPanel.tsx`. Toda ferramenta nova também entra em `components/layout/tools.ts` e ganha a ajuda dela em `components/help/helpContent.ts`.
