// Hosanna Ecran : ouvre /display?k=... en plein écran sur le projecteur, sans aucun clic.
// Raccourcis : Ctrl/Cmd+Maj+Q = quitter · Ctrl/Cmd+Maj+U = changer le lien · Ctrl/Cmd+R = recharger
const { app, BrowserWindow, screen, globalShortcut, ipcMain, Menu } = require("electron");
const fs = require("fs");
const path = require("path");

const cfgFile = () => path.join(app.getPath("userData"), "config.json");
const readCfg = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), "utf8")); } catch { return {}; } };
const writeCfg = (c) => { try { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(c, null, 2)); } catch {} };
const urlArg = process.argv.find((a) => a.startsWith("--url="));

let win = null, prompt = null;

// écran cible : le premier écran qui n'est pas l'écran principal (le projecteur), sinon le principal
const targetDisplay = () => {
  const all = screen.getAllDisplays();
  const main = screen.getPrimaryDisplay();
  return all.find((d) => d.id !== main.id) || main;
};

function openScreen(url) {
  if (win) { win.destroy(); win = null; }
  const d = targetDisplay();
  win = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    frame: false, backgroundColor: "#000000", autoHideMenuBar: true, show: false,
    webPreferences: { autoplayPolicy: "no-user-gesture-required", contextIsolation: true, backgroundThrottling: false },
  });
  win.once("ready-to-show", () => {
    win.show();
    if (process.platform === "darwin") win.setSimpleFullScreen(true); else win.setFullScreen(true);
  });
  win.webContents.on("did-fail-load", () => setTimeout(() => win && !win.isDestroyed() && win.loadURL(url), 3000));   // pas d'internet : on réessaie
  win.loadURL(url);
}

function askUrl() {
  if (prompt) return prompt.focus();
  prompt = new BrowserWindow({ width: 560, height: 260, resizable: false, title: "Hosanna Ecran",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true } });
  prompt.setMenuBarVisibility(false);
  prompt.loadFile(path.join(__dirname, "prompt.html"));
  prompt.on("closed", () => { prompt = null; if (!win) app.quit(); });
}

ipcMain.on("save-url", (_e, url) => {
  if (!/^https?:\/\/.+\/display\?/.test(String(url))) return;
  writeCfg({ ...readCfg(), url });
  prompt?.close();
  openScreen(url);
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const url = (urlArg && urlArg.slice(6)) || readCfg().url;
  if (url) openScreen(url); else askUrl();
  const sc = (k, f) => globalShortcut.register(k, f);
  sc("CommandOrControl+Shift+Q", () => app.quit());
  sc("CommandOrControl+Shift+U", askUrl);
  sc("CommandOrControl+R", () => win && win.webContents.reload());
  // projecteur branché / débranché pendant l'utilisation : on replace la fenêtre
  const replace = () => { if (!win || win.isDestroyed()) return; const d = targetDisplay(); win.setFullScreen(false); win.setBounds(d.bounds); win.setFullScreen(true); };
  screen.on("display-added", replace);
  screen.on("display-removed", replace);
});
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => app.quit());
