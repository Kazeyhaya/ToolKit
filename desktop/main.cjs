// Processo principal do Electron: abre uma janela e carrega o ToolKit (o dist do
// Vite, copiado para ./app) por file://. Nada roda com acesso ao Node no renderer.
const { app, BrowserWindow, shell, Menu, dialog } = require('electron')
const { autoUpdater } = require('electron-updater')
const path = require('node:path')

const INDEX = path.join(__dirname, 'app', 'index.html')
const ICON = path.join(__dirname, 'build', 'icon.ico')
const PRELOAD = path.join(__dirname, 'preload.cjs')

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#ffffff',
    title: 'ToolKit',
    icon: ICON,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: PRELOAD,
      additionalArguments: [`--toolkit-version=${app.getVersion()}`],
    },
  })

  win.loadFile(INDEX)

  // Links externos (CNPJ, planilha de versoes, downloads dos sistemas) abrem no
  // navegador do sistema, nunca dentro do app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  // Nao deixa navegar para fora do proprio app dentro da janela.
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault()
      if (url.startsWith('http://') || url.startsWith('https://')) void shell.openExternal(url)
    }
  })
}

// Busca atualizacoes no servidor interno (configurado no build via publish/generic).
// So no app empacotado: em dev nao existe app-update.yml.
function configurarAtualizacoes() {
  if (!app.isPackaged) return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('error', (erro) => console.error('auto-update:', erro?.message ?? erro))
  autoUpdater.on('update-downloaded', (info) => {
    void dialog
      .showMessageBox({
        type: 'info',
        buttons: ['Reiniciar e atualizar', 'Depois'],
        defaultId: 0,
        cancelId: 1,
        title: 'Atualização disponível',
        message: `Uma nova versão do ToolKit (${info.version}) foi baixada.`,
        detail: 'Reinicie o aplicativo para instalar. A atualização também é aplicada ao fechar.',
      })
      .then((r) => {
        if (r.response === 0) autoUpdater.quitAndInstall()
      })
  })
  // Erros de rede/servidor nao devem derrubar o app.
  autoUpdater.checkForUpdates().catch((erro) => console.error('auto-update:', erro?.message ?? erro))
}

// Sem a barra de menu padrao do Electron (Arquivo, Editar, etc.).
Menu.setApplicationMenu(null)

app.whenReady().then(() => {
  createWindow()
  configurarAtualizacoes()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
