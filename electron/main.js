const { app, BrowserWindow, protocol, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

// Register custom scheme privileges before app is ready
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    title: 'Smart Gold ERP Solution',
    icon: path.join(__dirname, '../assets/images/icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false, // Allows cross-origin requests to Railway & local backend
    },
    autoHideMenuBar: false,
  });

  const isDev = process.env.NODE_ENV === 'development';

  if (isDev) {
    mainWindow.loadURL('http://localhost:8081');
    mainWindow.webContents.openDevTools();
  } else {
    // Load using custom 'app://' protocol to resolve root absolute paths (e.g. /_expo/static/...)
    mainWindow.loadURL('app://dist/index.html');
  }

  // Allow opening DevTools with Ctrl+Shift+I or F12 for debugging
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // Setup custom protocol to serve static dist files cleanly
  protocol.handle('app', (request) => {
    try {
      const parsedUrl = new URL(request.url);
      let relativePath = decodeURIComponent(parsedUrl.pathname);

      if (relativePath.startsWith('/')) {
        relativePath = relativePath.slice(1);
      }

      const distDir = path.join(__dirname, '../dist');
      let targetPath = path.join(distDir, relativePath);

      // Default to index.html if file doesn't exist (SPA client routing)
      if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
        targetPath = path.join(distDir, 'index.html');
      }

      // Read and return response
      const buffer = fs.readFileSync(targetPath);
      let mimeType = 'text/html';

      if (targetPath.endsWith('.js')) mimeType = 'application/javascript';
      else if (targetPath.endsWith('.css')) mimeType = 'text/css';
      else if (targetPath.endsWith('.json')) mimeType = 'application/json';
      else if (targetPath.endsWith('.png')) mimeType = 'image/png';
      else if (targetPath.endsWith('.jpg') || targetPath.endsWith('.jpeg')) mimeType = 'image/jpeg';
      else if (targetPath.endsWith('.svg')) mimeType = 'image/svg+xml';
      else if (targetPath.endsWith('.ico')) mimeType = 'image/x-icon';
      else if (targetPath.endsWith('.woff2')) mimeType = 'font/woff2';
      else if (targetPath.endsWith('.woff')) mimeType = 'font/woff';
      else if (targetPath.endsWith('.ttf')) mimeType = 'font/ttf';

      return new Response(buffer, {
        headers: { 'Content-Type': mimeType },
      });
    } catch (err) {
      console.error('Protocol handler error:', err);
      return new Response('Not found', { status: 404 });
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
