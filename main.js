const { app, BrowserWindow, ipcMain, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let state = {
  text: '',
  opacity: 1,
  pinned: true,
  collapsed: false,
  x: undefined,
  y: undefined,
  width: 380,
  height: 480
};
let normalBounds = null;
let saveTimer = null;
let suppressBoundsSave = false;

function statePath() {
  return path.join(app.getPath('userData'), 'nota-state.json');
}

function loadState() {
  try {
    const raw = fs.readFileSync(statePath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      state = { ...state, ...parsed };
    }
  } catch (_) {
    // First run: keep defaults.
  }
  if (typeof state.opacity !== 'number' || Number.isNaN(state.opacity)) state.opacity = 1;
  state.opacity = Math.min(1, Math.max(0.4, state.opacity));
  if (typeof state.text !== 'string') state.text = '';
  if (typeof state.pinned !== 'boolean') state.pinned = true;
  if (typeof state.width !== 'number' || state.width < 220) state.width = 380;
  if (typeof state.height !== 'number' || state.height < 140) state.height = 480;
}

function persist() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    if (!suppressBoundsSave && !state.collapsed) {
      const bounds = mainWindow.isMaximized() ? mainWindow.getNormalBounds() : mainWindow.getBounds();
      state.x = bounds.x;
      state.y = bounds.y;
      state.width = bounds.width;
      state.height = bounds.height;
    }
    fs.mkdirSync(path.dirname(statePath()), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify(state, null, 2), 'utf8');
  } catch (_) {
    // Persistence failures must never crash the note window.
  }
}

function schedulePersist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 200);
}

function applyAlwaysOnTop() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (state.pinned) {
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
  } else {
    mainWindow.setAlwaysOnTop(false);
  }
}

function setCollapsed(collapsed) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (collapsed === state.collapsed) return;
  suppressBoundsSave = true;
  if (collapsed) {
    normalBounds = mainWindow.isMaximized() ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    state.x = normalBounds.x;
    state.y = normalBounds.y;
    state.width = normalBounds.width;
    state.height = normalBounds.height;
    mainWindow.setMinimumSize(220, 38);
    const b = mainWindow.getBounds();
    mainWindow.setBounds({ x: b.x, y: b.y, width: b.width, height: 38 });
  } else {
    const prev = normalBounds || { width: state.width, height: state.height };
    mainWindow.setMinimumSize(220, 140);
    const b = mainWindow.getBounds();
    mainWindow.setBounds({
      x: b.x,
      y: b.y,
      width: prev.width || state.width,
      height: prev.height || state.height
    });
    normalBounds = null;
  }
  state.collapsed = collapsed;
  persist();
  suppressBoundsSave = false;
  mainWindow.webContents.send('state-changed', {
    pinned: state.pinned,
    collapsed: state.collapsed,
    opacity: state.opacity
  });
}

function createWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.collapsed ? 38 : state.height,
    minWidth: 220,
    minHeight: state.collapsed ? 38 : 140,
    x: typeof state.x === 'number' ? state.x : undefined,
    y: typeof state.y === 'number' ? state.y : undefined,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    transparent: false,
    backgroundColor: '#18181B',
    opacity: state.opacity,
    show: false,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.setMenu(null);
  applyAlwaysOnTop();

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.once('did-finish-load', () => {
    mainWindow.webContents.send('state-changed', {
      pinned: state.pinned,
      collapsed: state.collapsed,
      opacity: state.opacity
    });
  });

  mainWindow.on('move', schedulePersist);
  mainWindow.on('resize', schedulePersist);
  mainWindow.on('maximize', () => {
    mainWindow.webContents.send('maximize-changed', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send('maximize-changed', false);
    schedulePersist();
  });
  mainWindow.on('close', () => {
    persist();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadFile('index.html');
}

app.whenReady().then(() => {
  loadState();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-state', () => ({
  text: state.text,
  opacity: state.opacity,
  pinned: state.pinned,
  collapsed: state.collapsed
}));

ipcMain.on('save-text', (_event, text) => {
  if (typeof text === 'string') {
    state.text = text;
    schedulePersist();
  }
});

ipcMain.on('save-opacity', (_event, opacity) => {
  if (typeof opacity !== 'number' || Number.isNaN(opacity)) return;
  state.opacity = Math.min(1, Math.max(0.4, opacity));
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setOpacity(state.opacity);
  }
  schedulePersist();
});

ipcMain.on('copy-all', (_event, text) => {
  if (typeof text === 'string') clipboard.writeText(text);
});

ipcMain.on('window-action', (_event, action) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  switch (action) {
    case 'minimize':
      mainWindow.minimize();
      break;
    case 'toggle-maximize':
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
      break;
    case 'toggle-pin':
      state.pinned = !state.pinned;
      applyAlwaysOnTop();
      persist();
      mainWindow.webContents.send('state-changed', {
        pinned: state.pinned,
        collapsed: state.collapsed,
        opacity: state.opacity
      });
      break;
    case 'toggle-collapse':
      setCollapsed(!state.collapsed);
      break;
    case 'close':
      persist();
      mainWindow.close();
      break;
    default:
      break;
  }
});
