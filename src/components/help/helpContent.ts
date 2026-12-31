import type { ToolMode } from '../../core/types'

export interface ToolHelp {
  /** Situações em que a ferramenta ajuda. */
  when: string
  steps: string[]
  /** O que cada aba ou botão importante faz, e o que convém saber. */
  tips: string[]
}

/**
 * Textos do ícone de ajuda de cada ferramenta, reunidos também na página "Ajuda".
 * Uma ferramenta nova só compila depois de ganhar o texto dela aqui.
 */
export const TOOL_HELP: Record<ToolMode, ToolHelp> = {
  select: {
    when: 'Você quer consultar, alterar, incluir ou apagar linhas sem escrever o SQL à mão.',
    steps: [
      'Escolha o comando: SELECT, UPDATE, INSERT ou DELETE.',
      'Escreva a tabela e as colunas. Dá para colar várias de uma vez.',
      'Em Condições, escolha a comparação e o tipo do valor.',
      'Confira os avisos embaixo e clique em Copiar SQL.',
    ],
    tips: [
      "Texto sai entre aspas e Número sem. Código completa os zeros: 7349 vira '07349'.",
      'UPDATE e DELETE sem WHERE só saem marcando a opção em Segurança.',
      'A tabela e as condições continuam ao trocar de comando: confira com SELECT e depois troque.',
      'Ao somar ou contar, as outras colunas entram sozinhas no GROUP BY.',
      'No servidor da empresa, Executar mostra as linhas no banco de teste, só para leitura.',
    ],
  },
  in: {
    when: 'Você tem uma lista de códigos e quer consultar ou alterar só eles no banco.',
    steps: [
      'Cole os códigos, um por linha ou separados por vírgula.',
      'Em Parâmetros, escolha se quer só o IN, um WHERE ou o SELECT completo.',
      'Confira os avisos embaixo e clique em Copiar SQL.',
    ],
    tips: [
      'Em Zeros à esquerda, Completar leva 389 a 00389. Adicionar põe sempre 5 zeros: 00000389.',
      'Listas grandes são divididas em blocos de até 1000 códigos.',
    ],
  },
  update: {
    when: 'Você tem uma planilha com o código e o valor novo, e quer gravar isso no banco.',
    steps: [
      'Copie as duas colunas do Excel e cole aqui.',
      'Em Destino, informe a tabela e os campos. Sem o Campo do valor, não dá para copiar.',
      'Use Gerar SELECT de conferência para ver as linhas antes de alterar.',
      'Copie o script e execute no banco.',
    ],
    tips: [
      'Envolver em transação deixa você desfazer com ROLLBACK se algo sair errado.',
      'Presets guardam a tabela e os campos que você usa sempre.',
      'Para atualizar NCM, troque O que foi colado para Código e NCM.',
    ],
  },
  format: {
    when: 'Você recebeu um SQL bagunçado e quer entender o que ele faz.',
    steps: ['Cole o SQL.', 'Escolha o banco de dados e o estilo em Parâmetros.', 'Copie o resultado.'],
    tips: ['Só mudam espaços, quebras de linha e maiúsculas. Se algo mais fosse mudar, nada é gerado.'],
  },
  templates: {
    when: 'Você vai repetir um script conhecido, como trocar um NCM que deixou de existir ou copiar a tributação de um produto.',
    steps: ['Escolha o script.', 'Preencha a tabela, as colunas e os valores.', 'Copie o script e execute no banco.'],
    tips: [
      'Os scripts que alteram dados já vêm com o SELECT de conferência e a transação.',
      'Copiar a tabela antes guarda uma cópia com a data no nome, que fica mesmo com ROLLBACK.',
      'O banco, os zeros dos códigos e os prefixos seguem os Parâmetros.',
    ],
  },
  sqldiff: {
    when: 'Você tem duas versões de um SQL e quer saber o que mudou, como antes e depois de uma alteração.',
    steps: [
      'Cole a primeira versão em SQL A e a segunda em SQL B.',
      'Veja as diferenças embaixo: em vermelho o que só está no A, em verde o que só está no B.',
    ],
    tips: [
      'Organizar antes de comparar deixa os dois do mesmo jeito: espaços e quebras de linha não contam.',
      'Só as mudanças esconde os trechos iguais e deixa duas linhas em volta de cada mudança.',
      'Serve para qualquer texto: desmarque Organizar para comparar como foi colado.',
    ],
  },
  excel: {
    when: 'Você quer gerar um comando por linha da planilha, ou entender uma fórmula que monta SQL.',
    steps: [
      'Cole o SQL de uma linha para virar fórmula. Ou cole uma fórmula, que começa com =, para virar SQL.',
      'Em Valores da planilha, escreva a coluna (C) ou a célula exata (C4) de cada valor.',
      'Copie a fórmula, cole na linha indicada na Conferência e arraste para baixo.',
    ],
    tips: [
      'Para trazer vários códigos em um IN, escreva o intervalo, como A1:A100. Precisa do Excel 2019 ou mais novo.',
      'Em branco, o valor fica fixo na fórmula.',
      'O código do produto é completado até 5 dígitos: 987 vira 00987. Em Tratar como, Adicionar zeros põe sempre 5: 00000987.',
      'O NCM é completado até 8 dígitos, porque o Excel apaga o zero do começo: 2013000 vira 02013000.',
      'O banco escolhido adapta o comando. O que precisa de troca manual aparece na Conferência.',
      'Se o Excel mostrar #NOME?, troque o Idioma das funções.',
    ],
  },
  compare: {
    when: 'Você quer saber o que falta entre duas listas, ou se duas colunas andam sempre juntas, como NCM e cClassTrib.',
    steps: [
      'Duas listas: cole uma em cada lado e veja o que está só em A, só em B e nas duas.',
      'Colunas da planilha: cole a tabela com o cabeçalho e escolha a coluna base e a coluna a conferir.',
      'Em O que gerar, veja as divergências, a situação de cada linha ou a fórmula para o Excel.',
    ],
    tips: [
      '00378 e 378 são o mesmo código quando os zeros à esquerda são completados.',
      'Nas colunas, informe onde a tabela começa na planilha para os números das linhas baterem.',
    ],
  },
  xml: {
    when: 'Uma nota foi rejeitada, ou você quer conferir o XML antes de enviar.',
    steps: [
      'Cole o XML ou abra o arquivo.',
      'Veja os erros na Conferência. O número da linha leva até o ponto do XML.',
      'Use Analisar para ver o XML inteiro em tela cheia, com cada erro embaixo da linha.',
    ],
    tips: [
      'Na análise, procure por texto, nome do campo ou valor, ou vá direto a uma linha.',
      'Dá para corrigir no formatado ou na análise: o original recebe a mesma alteração.',
      'Passar aqui não garante a autorização: cadastro, NCM vigente e assinatura não são conferidos.',
      'Envie sempre o arquivo original. Organizar ou alterar um XML assinado invalida a assinatura.',
    ],
  },
  nfe: {
    when: 'Você tem uma chave de acesso, quer ver uma nota sem abrir outro programa, ou entender um cStat.',
    steps: [
      'Analisador de chave: cole a chave para ver UF, data, emitente, série e número.',
      'Formatador de chave: cole um texto com várias chaves para receber uma por linha.',
      'Visualizador DANFe: mostra na tela a nota do XML.',
      'Rejeições: escreva o cStat ou cole a mensagem da SEFAZ para ver o texto oficial.',
    ],
    tips: [
      'O XML é o mesmo de Validar XML: não precisa colar de novo.',
      'A visualização não é um DANFE e não tem validade fiscal.',
      'Um mesmo cStat pode ter outro texto em outro serviço, como eventos. Confira qual serviço devolveu.',
    ],
  },
  taxes: {
    when: 'Você quer conferir os impostos de um item, ou ver o que muda na nota quando um valor muda.',
    steps: [
      'Um item: escolha o ano, preencha os valores como estão no XML e compare cada campo calculado.',
      'Recalcular a nota: mude a quantidade, o preço, o desconto ou a alíquota de um item do XML de Validar XML.',
      'Veja o antes e o depois de cada imposto, dos totais e do pagamento, e confira o XML novo em Validar XML.',
    ],
    tips: [
      'A SEFAZ aceita diferença de até R$ 0,01 em cada valor.',
      'A tabela 2026 × 2027 mostra o mesmo item nos dois anos: em 2027, PIS e COFINS acabam e a CBS sobe.',
      'O recálculo usa a conta que o próprio XML já fazia, como o PIS com ou sem o ICMS na base.',
      'Mudar o XML invalida a assinatura: o sistema precisa gerar a nota de novo com os valores certos.',
    ],
  },
  rtc: {
    when: 'Você tem a planilha de tributação do cliente e precisa gerar o modelo RTC que o importador do iCompany lê.',
    steps: [
      'Abra a planilha do cliente (.xlsx, .ods ou .csv).',
      'Confira a linha do cabeçalho e o de-para das colunas: o ToolKit já liga as que reconhece pelo nome.',
      'Marque ×100 nas alíquotas que vêm em fração (0,009 em vez de 0,9).',
      'Veja a prévia das abas (Regras, NCM, Exceções, ICMS_CFOP) e clique em Baixar modelo RTC.',
      'Importe o arquivo na tela de importação da tributação RTC do iCompany, onde dá para conferir e escolher o que gravar.',
    ],
    tips: [
      'A linha do cabeçalho é encontrada sozinha; se a destacada não for a dos nomes das colunas, ajuste o número.',
      'Cada combinação de CST, cClassTrib, alíquotas e reduções vira uma regra (R001, R002…), da que tem mais produtos para a que tem menos.',
      'Cada NCM recebe a regra da maioria dos seus produtos; os produtos que fogem viram exceção por produto (E001, E002…).',
      'Linhas sem NCM que citam CFOPs na descrição, como "(CFOP: 5910, 6910)", viram regra por CFOP na aba ICMS_CFOP. Informe as lojas e tabelas de ICMS aqui ou escolha na importação.',
      'Erros são linhas que ficam de fora da planilha gerada; avisos (como cClassTrib fora da tabela oficial) não impedem nada, mas vale conferir.',
      'O modelo preenchido mantém a formatação, as listas e as fórmulas de conferência do arquivo original do importador.',
      'Nada da planilha é salvo nem sai do computador.',
    ],
  },
  ncm: {
    when: 'Você precisa achar o NCM de um produto, ou conferir os NCMs de um cadastro antes de emitir notas.',
    steps: [
      'Procurar: escreva o começo do código ou palavras da descrição.',
      'Conferir lista: cole a coluna de NCM da planilha.',
      'Copie o resultado: o NCM, a situação e a descrição completa.',
    ],
    tips: [
      'A tabela é a vigente do Siscomex, com a data no alto. Ela é atualizada a cada nova versão do site.',
      'Um "Outros" só faz sentido com o caminho: a descrição mostra a posição e os níveis acima.',
      'NCM com 7 números perdeu o zero no Excel e é completado, com aviso.',
      'A tributação de cada NCM não é conferida aqui.',
    ],
  },
  cnpj: {
    when: 'Você precisa dos dados de uma empresa para fazer ou conferir um cadastro.',
    steps: ['Cole o CNPJ. A consulta começa sozinha.', 'Copie cada dado pelo botão ao lado dele.'],
    tips: ['O CNPJ digitado vai para a CNPJá, um serviço de fora da empresa.', 'Inscrição estadual e Simples Nacional não aparecem.'],
  },
  documents: {
    when: 'Você vai importar um cadastro, ou quer achar CPF, CNPJ, Inscrição Estadual ou código de barras errado.',
    steps: [
      'Escolha o tipo de documento e cole a coluna, ou várias colunas da planilha.',
      'Veja a situação de cada um. Os inválidos mostram o motivo.',
      'Em Mostrar, escolha Só os inválidos para copiar o que precisa de correção.',
    ],
    tips: [
      'Só os dígitos são conferidos. Para saber se a empresa está ativa, use Consultar CNPJ.',
      'Os zeros à esquerda que o Excel apagou são completados, com um aviso.',
      'O CNPJ com letras também é aceito.',
      'Na Inscrição Estadual, a UF pode vir em outra coluna da mesma linha. Sem ela, use o campo Estado.',
      'No código de barras, o prefixo 2 é de uso interno da loja: na NF-e vai SEM GTIN.',
    ],
  },
  testdata: {
    when: 'Você precisa de clientes, empresas ou produtos para testar uma tela, uma importação ou uma nota.',
    steps: [
      'Escolha o que gerar, a quantidade e o estado. Em produtos, escolha também o grupo.',
      'Em Formato, escolha a lista para o Excel ou os comandos INSERT.',
      'Copie tudo, ou use Copiar só para levar uma coluna. Gerar outros sorteia dados novos.',
    ],
    tips: [
      'Use só em base de teste. Um número sorteado pode coincidir com um documento real.',
      'A cidade é sempre a capital do estado, com o código do IBGE. O CEP pode não existir nos Correios.',
      'Os produtos são inventados, mas os NCMs existem na tabela oficial. Nenhum se repete até a lista acabar.',
      'O EAN e a Inscrição Estadual passam na conferência de dígitos. No INSERT, eles começam desmarcados.',
      'No INSERT, escreva a tabela e as colunas do seu sistema. Os nomes ficam salvos neste navegador.',
    ],
  },
  json: {
    when: 'Uma API ou um log trouxe um JSON difícil de ler, ou você quer levar a lista dele para o Excel.',
    steps: [
      'Cole o JSON ou abra o arquivo. Se houver erro, a Conferência mostra a linha e o motivo.',
      'Em O que gerar, escolha organizado, em uma linha, tabela para o Excel ou CSV.',
      'Na tabela e no CSV, escolha em Lista o que vira linha. Copie o resultado.',
    ],
    tips: [
      'Para ler melhor, recolha os grupos pelas setas ou marque Grupos curtos em uma linha.',
      'Os valores não mudam: números longos e campos repetidos ficam como foram colados.',
      'Repetir os dados de fora da lista põe, por exemplo, o número do pedido em cada item.',
      'A Conferência diz quais colunas deixar no formato Texto do Excel antes de colar.',
    ],
  },
  csv: {
    when: 'O DBeaver só exportou em CSV e você quer uma planilha, ou um CSV não importa ou precisa virar JSON.',
    steps: [
      'Abra o arquivo ou cole o conteúdo. O separador é descoberto sozinho.',
      'Veja na Conferência as linhas com colunas faltando ou sobrando.',
      'Confira a planilha na tela e clique em Baixar .xlsx. Para outro formato, mude em O que gerar.',
    ],
    tips: [
      'A planilha vem com filtro, cabeçalho fixo, larguras ajustadas, e números e datas de verdade.',
      'Códigos, NCM, CNPJ e colunas com zero à esquerda vão como texto. A Conferência diz o que virou número ou data.',
      'Se um texto tem o próprio separador, ele precisa estar entre aspas. Na saída, as aspas são postas sozinhas.',
      'Com dois cliques no .csv, o Excel apaga os zeros à esquerda. No .xlsx, eles continuam.',
      'Para ir de JSON a CSV, use Formatar JSON.',
    ],
  },
  text: {
    when: 'Um texto precisa de ajuste antes de ir para o banco, ou uma integração mandou um código que você quer abrir.',
    steps: [
      'Limpar texto: tira acentos, espaços e repetidos, e troca maiúsculas e quebras de linha.',
      'Codificar e decodificar: abre e cria Base64, códigos de URL e hashes.',
    ],
    tips: [
      'Em Tamanho do campo, informe o limite da coluna no banco para destacar o que não cabe.',
      'Abrir Base64 também descompacta o docZip da SEFAZ e reconhece PDF e imagens.',
      'MD5 e SHA só vão em um sentido: não dá para voltar ao texto original.',
      'Conferir hash calcula o hash do texto e diz se bate com o que você colar.',
    ],
  },
  releases: {
    when: 'Você precisa saber qual é a última versão de um sistema, ou baixar o instalador dela.',
    steps: ['Procure o sistema.', 'Copie a versão, ou use Baixar ou Abrir.', 'Copiar lista leva todas para uma mensagem.'],
    tips: [
      'A lista vem de uma planilha do Google. Uma mudança lá pode levar alguns minutos para aparecer aqui.',
      'Sem internet, aparece a última lista lida, com a data.',
      'Com a coluna Atualizado em na planilha, versões de até 15 dias têm a marca Nova.',
    ],
  },
  dates: {
    when: 'Você quer conferir um prazo, um vencimento ou quantos dias se passaram.',
    steps: [
      'Dias entre duas datas: escolha as duas datas.',
      'Somar ou subtrair: escolha a data, a quantidade e a unidade.',
      'Copie o resultado pelo botão ao lado dele.',
    ],
    tips: ['Dias úteis são de segunda a sexta. Feriados não são descontados.'],
  },
}

/** "Preciso de…", no alto da página de ajuda. */
export const NEEDS: { need: string; mode: ToolMode }[] = [
  { need: 'Montar uma consulta no banco', mode: 'select' },
  { need: 'Montar um UPDATE, INSERT ou DELETE', mode: 'select' },
  { need: 'Consultar vários códigos no banco', mode: 'in' },
  { need: 'Gravar no banco o que está na planilha', mode: 'update' },
  { need: 'Trocar um NCM ou copiar a tributação de um produto', mode: 'templates' },
  { need: 'Entender um SQL bagunçado', mode: 'format' },
  { need: 'Ver o que mudou entre dois SQLs', mode: 'sqldiff' },
  { need: 'Gerar comandos SQL dentro do Excel', mode: 'excel' },
  { need: 'Entender por que a nota foi rejeitada', mode: 'xml' },
  { need: 'Saber o que quer dizer um cStat da SEFAZ', mode: 'nfe' },
  { need: 'Saber o que falta entre duas listas', mode: 'compare' },
  { need: 'Achar NCM com mais de um cClassTrib', mode: 'compare' },
  { need: 'Achar ou conferir um NCM', mode: 'ncm' },
  { need: 'Conferir o ICMS, a ST ou o IBS e a CBS de um item', mode: 'taxes' },
  { need: 'Ver o efeito de mudar o valor de um produto na nota', mode: 'taxes' },
  { need: 'Gerar a planilha de importação de IBS/CBS do iCompany', mode: 'rtc' },
  { need: 'Converter a tributação do cliente para o modelo do iCompany', mode: 'rtc' },
  { need: 'Preencher o cadastro de uma empresa', mode: 'cnpj' },
  { need: 'Achar CPF ou CNPJ errado', mode: 'documents' },
  { need: 'Conferir Inscrição Estadual ou código de barras', mode: 'documents' },
  { need: 'Criar clientes para testar', mode: 'testdata' },
  { need: 'Levar um JSON para o Excel', mode: 'json' },
  { need: 'Abrir um conteúdo em Base64', mode: 'text' },
  { need: 'Transformar um CSV do DBeaver em planilha', mode: 'csv' },
  { need: 'Arrumar um CSV que não importa', mode: 'csv' },
]

/**
 * Termos que a pessoa pode digitar na busca da tela inicial e que nem sempre
 * aparecem no nome ou na descrição da ferramenta. Ajudam o recomendador a acertar.
 */
export const TOOL_KEYWORDS: Partial<Record<ToolMode, string[]>> = {
  select: ['consulta', 'consultar', 'query', 'buscar no banco', 'select', 'where', 'tabela', 'insert', 'delete'],
  in: ['lista de codigos', 'varios codigos', 'clausula in', 'consultar codigos'],
  update: ['atualizar', 'gravar no banco', 'alterar precos', 'update por codigo', 'planilha para update'],
  templates: ['script pronto', 'modelo de script', 'trocar ncm', 'copiar tributacao', 'produto modelo'],
  format: ['formatar sql', 'organizar sql', 'indentar', 'sql baguncado', 'deixar legivel'],
  sqldiff: ['comparar sql', 'diferenca entre sql', 'diff', 'antes e depois', 'o que mudou no sql'],
  excel: ['formula do excel', 'excel', 'celula', 'arrastar formula', 'sql no excel'],
  compare: ['comparar listas', 'o que falta', 'diferenca entre listas', 'bater listas', 'conferir colunas', 'ncm com cclasstrib'],
  xml: ['xml da nota', 'nota rejeitada', 'rejeicao', 'sefaz', 'esquema', 'validar nota', 'erro na nota'],
  nfe: ['chave de acesso', 'danfe', 'cstat', 'rejeicao', 'visualizar nota', 'nfe'],
  ncm: ['ncm', 'classificacao fiscal', 'siscomex', 'codigo ncm', 'achar ncm'],
  taxes: ['imposto', 'icms', 'st', 'ibs', 'cbs', 'pis', 'cofins', 'calcular imposto', 'reforma tributaria', '2026', '2027', 'recalcular nota'],
  rtc: ['rtc', 'normalizador', 'ibs', 'cbs', 'reforma tributaria', 'importar tributacao', 'modelo de tributacao', 'planilha do cliente', 'cclasstrib', 'icompany', 'de para de colunas'],
  cnpj: ['cnpj', 'empresa', 'razao social', 'dados da empresa', 'receita', 'cadastro de empresa'],
  documents: ['cpf', 'cnpj', 'inscricao estadual', 'codigo de barras', 'ean', 'gtin', 'validar documento', 'digito verificador'],
  testdata: ['dados de teste', 'massa de dados', 'ficticio', 'gerar clientes', 'gerar produtos', 'fake'],
  json: ['json', 'api', 'log', 'formatar json', 'json para tabela'],
  csv: ['csv', 'planilha', 'xlsx', 'dbeaver', 'importar csv', 'separador', 'virgula ou ponto e virgula'],
  text: ['texto', 'base64', 'limpar texto', 'acentos', 'hash', 'md5', 'sha', 'url', 'maiusculas', 'minusculas', 'codificar'],
  dates: ['data', 'prazo', 'vencimento', 'dias uteis', 'calcular data', 'diferenca de dias', 'somar dias'],
  releases: ['versao', 'versoes', 'instalador', 'baixar sistema', 'atualizacao', 'ultima versao'],
}

/** O que funciona do mesmo jeito em várias ferramentas. */
export const GENERAL_HELP: { title: string; text: string }[] = [
  {
    title: 'Colar e copiar',
    text: 'Cole os dados à esquerda e copie o resultado à direita. Usar exemplo mostra a ferramenta funcionando. Também dá para abrir e baixar arquivos.',
  },
  {
    title: 'Tabelas',
    text: 'O que vai para o Excel aparece em grade, como na planilha. Use Procurar para achar uma linha e Ampliar para usar a janela inteira. O botão ao lado mostra o texto.',
  },
  {
    title: 'Conferência',
    text: 'Fica embaixo e mostra erros, avisos e o que foi ajustado. Clique no número da linha para ir até ela.',
  },
  {
    title: 'Parâmetros',
    text: 'Ficam à direita em algumas ferramentas e são lembrados no seu navegador. Cada ferramenta tem os seus. O banco de dados começa em PostgreSQL.',
  },
  {
    title: 'Seus dados',
    text: 'O que você cola não é salvo nem sai do computador. A exceção é Consultar CNPJ, que envia o CNPJ digitado à CNPJá.',
  },
]
