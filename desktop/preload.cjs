const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('midwayDesktop', {
  isDesktop: true,
  platform: process.platform,
  getOverlayMode: () => ipcRenderer.invoke('desktop:get-overlay-mode'),
  setOverlayVisible: (visible) => ipcRenderer.invoke('desktop:set-overlay-visible', Boolean(visible)),
  setInteractive: (interactive) =>
    ipcRenderer.invoke('desktop:set-interactive', Boolean(interactive)),
  showControlWindow: () => ipcRenderer.invoke('desktop:show-control-window'),
  onOverlayMode: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, mode) => callback(mode);
    ipcRenderer.on('desktop:overlay-mode', listener);
    return () => ipcRenderer.removeListener('desktop:overlay-mode', listener);
  },
  getUpdateState: () => ipcRenderer.invoke('desktop:get-update-state'),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
  openReleasePage: () => ipcRenderer.invoke('desktop:open-release-page'),
  onUpdateState: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('desktop:update-state', listener);
    return () => ipcRenderer.removeListener('desktop:update-state', listener);
  },
  getPlusStatus: () => ipcRenderer.invoke('desktop:get-plus-status'),
  getPlusView: () => ipcRenderer.invoke('desktop:get-plus-view'),
  openPlusWindow: () => ipcRenderer.invoke('desktop:open-plus-window'),
  actPlus: (what, key = '', val = true) => ipcRenderer.invoke('desktop:plus-act', { what, key, val }),
  onPlusStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('desktop:plus-status', listener);
    return () => ipcRenderer.removeListener('desktop:plus-status', listener);
  },
  onPlusView: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, view) => callback(view);
    ipcRenderer.on('desktop:plus-view', listener);
    return () => ipcRenderer.removeListener('desktop:plus-view', listener);
  },
});
