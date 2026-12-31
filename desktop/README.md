# ToolKit Desktop (Electron)

Empacota o ToolKit como aplicativo de desktop para Windows, a partir do mesmo
`dist/` que o build web gera. As dependências do Electron ficam **só nesta pasta**,
para não entrarem no deploy web do servidor interno.

## Como funciona

- `main.cjs` abre uma janela e carrega `app/index.html` por `file://`.
- `copy-dist.mjs` copia o `../dist` (build do Vite) para `./app` antes de empacotar.
- Links externos (consulta de CNPJ, planilha de versões, downloads dos sistemas)
  abrem no navegador do sistema.
- O botão **Executar** (banco de teste) depende do serviço `/api` do servidor e
  não aparece no app de desktop — é um recurso de servidor.

## Gerar o instalador

Na **raiz do projeto**, gere o build web primeiro (com as variáveis de ambiente
de produção, se quiser a aba Versões):

```
npm run build
```

Depois, nesta pasta:

```
cd desktop
npm install        # baixa Electron + electron-builder (só na primeira vez)
npm run dist       # gera release/ com o instalador (.exe) e a versão portátil
```

Saídas em `desktop/release/`:

- `ToolKit Setup <versão>.exe` — instalador (NSIS), com atalhos e escolha de pasta.
- `ToolKit-<versão>-portatil.exe` — portátil, roda sem instalar.

Para testar sem empacotar:

```
npm start          # abre o app apontando para o dist atual
npm run dist:dir   # só descompactado, em release/win-unpacked (build mais rápido)
```

## Observações

- O ícone fica em `build/icon.ico` (gerado a partir do `public/favicon.svg`).
- `app/` e `release/` são saídas de build e não vão para o Git.
- Se a consulta de CNPJ ou a aba Versões falharem no app por CORS (origem
  `file://`), dá para rotear essas chamadas pelo processo principal do Electron —
  ainda não foi necessário.
