"use strict";

const { contextBridge, ipcRenderer } = require("electron");

// Only expose helpers to the bundled local setup/offline pages (never to remote origins)
if (window.location.protocol === "file:") {
  contextBridge.exposeInMainWorld("desktopAPI", {
    getConfig: () => ipcRenderer.invoke("desktop:get-config"),
    saveUrl: (url) => ipcRenderer.invoke("desktop:save-url", url),
    retry: () => ipcRenderer.invoke("desktop:retry"),
    openSetup: () => ipcRenderer.invoke("desktop:open-setup"),
    resetUrl: () => ipcRenderer.invoke("desktop:reset-url"),
  });
}
