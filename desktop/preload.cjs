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
});
