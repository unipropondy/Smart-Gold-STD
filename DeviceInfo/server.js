const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');

// Determine execution directory whether running as raw node or packaged pkg exe
const APP_DIR = process.pkg ? path.dirname(process.execPath) : __dirname;
const LOG_FILE = path.join(APP_DIR, 'device-info.log');

function log(msg) {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] ${msg}\n`;
  try {
    fs.appendFileSync(LOG_FILE, line, 'utf8');
  } catch (_) {}
  console.log(line.trim());
}

log('Starting DeviceInfo service initialization...');

let PORT = 5005;
let HOST = '127.0.0.1';
let ALLOWED_ORIGINS = [
  'https://smart-gold-std.unipropondy-uni.workers.dev',
  'https://smart-gold-std-production.up.railway.app',
  'http://localhost:8081',
  'http://localhost:3000',
  'http://127.0.0.1:8081',
  'http://127.0.0.1:3000',
];

// Load environment variables from .env file if present
try {
  const envPath = path.join(APP_DIR, '.env');
  if (fs.existsSync(envPath)) {
    const envData = fs.readFileSync(envPath, 'utf8');
    envData.split(/\r?\n/).forEach((line) => {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1].trim();
        const value = (match[2] || '').trim();
        if (key === 'PORT') PORT = parseInt(value, 10) || 5005;
        if (key === 'HOST') HOST = value || '127.0.0.1';
        if (key === 'ALLOWED_ORIGINS') {
          ALLOWED_ORIGINS = value
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean);
        }
      }
    });
  }
} catch (e) {
  log(`Warning reading .env: ${e.message}`);
}

// Function to retrieve actual Windows PC Name
function getWindowsComputerName() {
  return (process.env.COMPUTERNAME || os.hostname() || '').trim();
}

// Function to retrieve actual Windows Login User Name
function getWindowsUserName() {
  try {
    const userInfo = os.userInfo();
    if (userInfo && userInfo.username) return userInfo.username.trim();
  } catch (e) {}
  return (process.env.USERNAME || process.env.USER || '').trim();
}

// Origin validation helper: checks explicit list, workers.dev, railway, or local LAN IP
function isAllowedOrigin(origin) {
  if (!origin) return true; // Direct non-browser calls
  
  if (ALLOWED_ORIGINS.includes(origin)) return true;

  try {
    const parsed = new URL(origin);
    const host = parsed.hostname;
    
    // Allow any subdomain of workers.dev or railway.app
    if (host.endsWith('.workers.dev') || host.endsWith('.up.railway.app') || host.endsWith('.railway.app')) {
      return true;
    }

    // Allow local LAN IPs
    const isLocalIP =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host);
    if (isLocalIP) return true;
  } catch (_) {}

  return false;
}

const server = http.createServer((req, res) => {
  const reqOrigin = req.headers['origin'];

  // Mirror allowed origin
  if (reqOrigin && isAllowedOrigin(reqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', reqOrigin);
    res.setHeader('Vary', 'Origin');
  } else if (!reqOrigin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }

  // Essential CORS and Chrome Private Network Access (PNA) headers
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Access-Control-Request-Private-Network');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');

  // Handle Chrome PNA OPTIONS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const cleanUrl = req.url.split('?')[0];

  if (req.method === 'GET' && (cleanUrl === '/system-info' || cleanUrl === '/')) {
    const computerName = getWindowsComputerName();
    const windowsUserName = getWindowsUserName();

    const responseData = {
      success: true,
      computerName,
      windowsUserName,
      platform: os.platform(),
    };

    log(`GET /system-info from [${reqOrigin || 'direct'}]: computerName=${computerName}, user=${windowsUserName}`);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(responseData));
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, message: 'Endpoint not found' }));
  }
});

// Single instance lock
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    log(`[SINGLE INSTANCE LOCK] Port ${PORT} already in use. Exiting duplicate.`);
    process.exit(0);
  } else {
    log(`[SERVER ERROR] ${err.message}`);
    process.exit(1);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  log(`=======================================================`);
  log(` DeviceInfo Service active and listening on port ${PORT}`);
  log(` Local Endpoint: http://127.0.0.1:${PORT}/system-info`);
  log(` Host PC Name:   ${getWindowsComputerName()}`);
  log(` Host User:      ${getWindowsUserName()}`);
  log(` Allowed:        ${ALLOWED_ORIGINS.join(', ')}`);
  log(`=======================================================`);
});

process.on('uncaughtException', (err) => {
  log(`FATAL: ${err.stack || err.message}`);
});
