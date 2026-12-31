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

## Atualização automática (auto-update)

O app procura novas versões num servidor interno (electron-updater, provider
`generic`). A URL **não fica no Git**: vem da variável `TOOLKIT_UPDATE_URL` no
momento do build (lida em `electron-builder.cjs`).

No servidor/máquina que gera o instalador:

```
set TOOLKIT_UPDATE_URL=http://servidor-interno/toolkit/   (PowerShell: $env:TOOLKIT_UPDATE_URL="...")
npm run dist
```

Para publicar uma versão nova:

1. Suba o número em `desktop/package.json` (ex.: 1.0.1).
2. `npm run dist` com a `TOOLKIT_UPDATE_URL` definida.
3. Copie para a pasta do servidor (a mesma URL) **três arquivos** de `release/`:
   `latest.yml`, `ToolKit Setup <versão>.exe` e `ToolKit Setup <versão>.exe.blockmap`.

Os apps instalados checam no início; quando há versão nova, baixam em segundo
plano e perguntam se querem reiniciar para instalar (também instala ao fechar).
Vale para o **instalador** (NSIS); o portátil roda, mas não se atualiza sozinho.
Sem a `TOOLKIT_UPDATE_URL` no build, o app só não encontra atualização.

## Observações

- O ícone fica em `build/icon.ico` (gerado a partir do `public/favicon.svg`).
- `app/` e `release/` são saídas de build e não vão para o Git.
- Se a consulta de CNPJ ou a aba Versões falharem no app por CORS (origem
  `file://`), dá para rotear essas chamadas pelo processo principal do Electron —
  ainda não foi necessário.
