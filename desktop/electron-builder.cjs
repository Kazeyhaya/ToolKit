// Config do electron-builder num arquivo .cjs para a URL de atualizacao vir do
// ambiente (TOOLKIT_UPDATE_URL), sem fixar o endereco do servidor interno no Git.
// No servidor que gera o instalador: set TOOLKIT_UPDATE_URL=http://.../toolkit/ antes de "npm run dist".

// Sem a variavel, aponta para um destino invalido: o app so nao encontra atualizacao.
const updateUrl = process.env.TOOLKIT_UPDATE_URL || 'http://localhost:0/toolkit-updates/'

module.exports = {
  appId: 'app.toolkit.desktop',
  productName: 'ToolKit',
  copyright: 'ToolKit',
  directories: {
    output: 'release',
    buildResources: 'build',
  },
  files: ['main.cjs', 'preload.cjs', 'app/**/*'],
  // Gera o app-update.yml (lido pelo electron-updater) e o latest.yml (publicado no servidor).
  publish: [{ provider: 'generic', url: updateUrl, channel: 'latest' }],
  win: {
    target: ['nsis', 'portable'],
    icon: 'build/icon.ico',
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'ToolKit',
  },
  portable: {
    artifactName: 'ToolKit-${version}-portatil.exe',
  },
}
