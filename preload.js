const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nota', {
  getState: () => ipcRenderer.invoke('get-state'),
  saveText: (text) => ipcRenderer.send('save-text', text),
  saveOpacity: (opacity) => ipcRenderer.send('save-opacity', opacity),
  copyAll: (text) => ipcRenderer.send('copy-all', text),
  windowAction: (action) => ipcRenderer.send('window-action', action),
  onStateChanged: (callback) => {
    ipcRenderer.on('state-changed', (_event, payload) => callback(payload));
  },
  onMaximizeChanged: (callback) => {
    ipcRenderer.on('maximize-changed', (_event, value) => callback(value));
  }
});
