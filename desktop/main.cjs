// Processo principal do Electron: abre uma janela e carrega o ToolKit (o dist do
// Vite, copiado para ./app) por file://. Nada roda com acesso ao Node no renderer.
const { app, BrowserWindow, shell, Menu } = require('electron')
const path = require('node:path')

const INDEX = path.join(__dirname, 'app', 'index.html')
const ICON = path.join(__dirname, 'build', 'icon.ico')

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

// Sem a barra de menu padrao do Electron (Arquivo, Editar, etc.).
Menu.setApplicationMenu(null)

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
