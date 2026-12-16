# Product

<!-- impeccable:product-schema 1 -->

Registro usado pela skill de design impeccable. Os itens marcados com (inferido) vieram do código e dos pedidos feitos, sem entrevista.

## Platform

web

## Users

Quem mantém a base de um ERP no SQL Server e precisa transformar planilhas em scripts (inferido). Trabalha no computador, com o Excel e o SSMS abertos ao lado, e repete a tarefa várias vezes por dia (inferido).

## Product Purpose

Transformar códigos e valores colados em SQL pronto para executar, sem erro de aspas, zeros à esquerda ou linha perdida. Dá certo quando a pessoa cola, confere e copia sem editar nada à mão.

## Positioning

Aponta a linha exata de cada problema e nunca descarta um dado em silêncio. Tudo roda no navegador; nada do que é colado sai do computador. A única exceção é o CNPJ digitado na aba "Consultar CNPJ", enviado à CNPJá, e a tela diz isso.

## Capabilities and Constraints

- Códigos têm 5 dígitos, são texto entre aspas simples e recebem zeros à esquerda.
- O banco padrão é o SQL Server; há suporte a PostgreSQL, MySQL, Oracle e SQL padrão.
- Precisa funcionar mesmo com o localStorage bloqueado.
- Notas fiscais são conferidas no esquema 4.00 e nas regras que só dependem do XML; nada é consultado na SEFAZ.
- A visualização do DANFE é só para conferência: sem validade fiscal, impressão ou exportação, e com essa identificação sempre à vista.
- Empresas são consultadas na API pública da CNPJá, sem chave: não traz inscrição estadual nem Simples Nacional.
- Interface em português do Brasil.

## Product Principles

1. Na dúvida, bloquear e explicar: um UPDATE incompleto não pode ser copiado.
2. Todo aviso diz o problema e leva à linha que o causou.
3. Formatar nunca muda o que o SQL faz.
4. Nunca inventar: o que falta em uma chave ou em um XML é mostrado como falta.

## Accessibility & Inclusion

Todas as ações funcionam pelo teclado, inclusive sair dos editores (Esc e depois Tab). Contraste mínimo de 4,5:1 nos textos, nos dois temas.
