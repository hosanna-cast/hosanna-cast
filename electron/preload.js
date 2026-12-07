const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("hosanna", { saveUrl: (u) => ipcRenderer.send("save-url", u) });
