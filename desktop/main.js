"use strict";

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  session,
  shell,
} = require("electron");
const path = require("path");
const fs = require("fs");
const { autoUpdater } = require("electron-updater");

const PARTITION = "persist:corporatemart";
const BUNDLED_CONFIG = loadJsonSafe(path.join(__dirname, "config.json"), {
  appUrl: "",
  appName: "CorporateMart HRMS",
  checkUpdatesOnLaunch: true,
  updateCheckIntervalHours: 4,
});

const USER_CONFIG_PATH = () => path.join(app.getPath("userData"), "server-config.json");
const WINDOW_STATE_PATH = () => path.join(app.getPath("userData"), "window-state.json");
const LOCAL_UI_DIR = path.join(__dirname, "ui");

let mainWindow = null;
let currentAppUrl = "";
let manualUpdateCheck = false;
let isDownloadingUpdate = false;
let updateCheckTimer = null;

function loadJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return { ...fallback, ...JSON.parse(fs.readFileSync(filePath, "utf8")) };
    }
  } catch {
    // Ignore malformed JSON and use fallback
  }
  return fallback;
}

function saveJsonSafe(filePath, data) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
  } catch {
    // Non-fatal persistence error
  }
}

function normalizeAppUrl(raw) {
  const s = String(raw || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  if (/YOUR-DOMAIN\.vercel\.app/i.test(s)) return "";
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "";
    }
    return parsed.origin;
  } catch {
    return "";
  }
}

function resolveAppUrl() {
  const envUrl = normalizeAppUrl(process.env.CORPORATEMART_APP_URL);
  if (envUrl) return envUrl;

  const saved = loadJsonSafe(USER_CONFIG_PATH(), {});
  const savedUrl = normalizeAppUrl(saved.appUrl);
  if (savedUrl) return savedUrl;

  return normalizeAppUrl(BUNDLED_CONFIG.appUrl);
}

function isSameOrigin(targetUrl, baseUrl) {
  if (!targetUrl || !baseUrl) return false;
  try {
    return new URL(targetUrl).origin === new URL(baseUrl).origin;
  } catch {
    return false;
  }
}

function isLocalUiSender(event) {
  const frameUrl = event?.senderFrame?.url || "";
  if (!frameUrl.startsWith("file://")) return false;
  try {
    const parsed = new URL(frameUrl);
    if (parsed.protocol !== "file:") return false;
    const reqPath = decodeURIComponent(parsed.pathname).replace(/^\/([A-Za-z]:)/, "$1").replace(/\\/g, "/").toLowerCase();
    const setupPath = path.join(LOCAL_UI_DIR, "setup.html").replace(/\\/g, "/").toLowerCase();
    const offlinePath = path.join(LOCAL_UI_DIR, "offline.html").replace(/\\/g, "/").toLowerCase();
    return reqPath === setupPath || reqPath === offlinePath;
  } catch {
    return false;
  }
}

function getAppIconPath() {
  const ico = path.join(__dirname, "assets", "icon.ico");
  const png = path.join(__dirname, "assets", "icon.png");
  if (process.platform === "win32" && fs.existsSync(ico)) return ico;
  return fs.existsSync(png) ? png : undefined;
}

function createWindowBounds() {
  const saved = loadJsonSafe(WINDOW_STATE_PATH(), { width: 1360, height: 860 });
  return {
    width: Math.max(1024, Number(saved.width) || 1360),
    height: Math.max(680, Number(saved.height) || 860),
    x: Number.isFinite(saved.x) ? saved.x : undefined,
    y: Number.isFinite(saved.y) ? saved.y : undefined,
    maximized: Boolean(saved.maximized),
  };
}

function persistWindowBounds(win) {
  if (!win || win.isDestroyed()) return;
  const maximized = win.isMaximized();
  const bounds = maximized ? win.getNormalBounds() : win.getBounds();
  saveJsonSafe(WINDOW_STATE_PATH(), { ...bounds, maximized });
}

function loadSetupPage(win, initialError = "") {
  if (!win || win.isDestroyed()) return;
  win.loadFile(path.join(LOCAL_UI_DIR, "setup.html"), {
    query: initialError ? { error: initialError } : {},
  });
}

function loadOfflinePage(win, reason = "") {
  if (!win || win.isDestroyed()) return;
  win.loadFile(path.join(LOCAL_UI_DIR, "offline.html"), {
    query: {
      url: currentAppUrl || "",
      reason: reason || "Could not reach the CorporateMart server.",
    },
  });
}

function navigateToApp(win, appUrl) {
  currentAppUrl = appUrl;
  buildAppMenu();
  win.loadURL(appUrl, {
    extraHeaders: "Cache-Control: no-cache, no-store, must-revalidate\nPragma: no-cache\n",
  }).catch((err) => {
    if (err?.code === "ERR_ABORTED" || err?.errno === -3) return;
    loadOfflinePage(win, err?.message || "Connection failed.");
  });
}

let flushCookiesTimer = null;

function flushPersistentCookies() {
  try {
    const appSession = session.fromPartition(PARTITION);
    appSession.cookies.flushStore().catch(() => null);
  } catch {
    // Non-fatal cookie flush error
  }
}

function scheduleCookieFlush() {
  if (flushCookiesTimer) clearTimeout(flushCookiesTimer);
  flushCookiesTimer = setTimeout(() => {
    flushCookiesTimer = null;
    flushPersistentCookies();
  }, 250);
}

function configureSessionPermissions() {
  const appSession = session.fromPartition(PARTITION);

  appSession.cookies.on("changed", (_event, cookie) => {
    if (cookie && (cookie.name === "hr_payroll_token" || cookie.name === "hr_payroll_refresh")) {
      scheduleCookieFlush();
    }
  });

  const ALLOWED_PERMISSIONS = new Set([
    "media",
    "geolocation",
    "clipboard-read",
    "clipboard-sanitized-write",
    "notifications",
  ]);

  appSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const reqUrl = requestingOrigin || webContents?.getURL() || "";
    return Boolean(
      ALLOWED_PERMISSIONS.has(permission) &&
      currentAppUrl &&
      isSameOrigin(reqUrl, currentAppUrl)
    );
  });

  appSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const reqUrl = details?.requestingUrl || webContents?.getURL() || "";
    const allowedMedia =
      ALLOWED_PERMISSIONS.has(permission) &&
      currentAppUrl &&
      isSameOrigin(reqUrl, currentAppUrl);
    callback(Boolean(allowedMedia));
  });

  // Always revalidate document/HTML requests so Vercel deploys show immediately
  appSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = { ...details.requestHeaders };
    if (
      details.resourceType === "mainFrame" &&
      currentAppUrl &&
      isSameOrigin(details.url, currentAppUrl)
    ) {
      headers["Cache-Control"] = "no-cache";
      headers.Pragma = "no-cache";
    }
    callback({ requestHeaders: headers });
  });

  appSession.on("will-download", (_event, item) => {
    item.once("done", (_e, state) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (state === "completed") {
        mainWindow.setProgressBar(-1);
      } else if (state === "interrupted") {
        mainWindow.setProgressBar(-1);
        dialog.showMessageBox(mainWindow, {
          type: "warning",
          title: "Download Interrupted",
          message: `Could not finish downloading "${item.getFilename()}".`,
        });
      }
    });
  });
}

function createMainWindow() {
  const bounds = createWindowBounds();
  const icon = getAppIconPath();

  const win = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: BUNDLED_CONFIG.appName || "CorporateMart HRMS",
    backgroundColor: "#0f172a",
    icon,
    autoHideMenuBar: false,
    webPreferences: {
      partition: PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload-local.js"),
      spellcheck: true,
    },
  });

  if (bounds.maximized) {
    win.maximize();
  }

  win.once("ready-to-show", () => {
    win.show();
  });

  win.on("close", () => {
    persistWindowBounds(win);
    flushPersistentCookies();
  });
  win.on("closed", () => {
    mainWindow = null;
  });

  win.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    // Ignore aborted navigations (-3) and local ui/ loads
    if (errorCode === -3 || String(validatedURL || "").startsWith("file://")) return;
    loadOfflinePage(win, `${errorDescription} (code ${errorCode})`);
  });

  win.webContents.on("will-navigate", (event, targetUrl) => {
    if (
      targetUrl.startsWith("blob:") ||
      targetUrl.startsWith("data:") ||
      (currentAppUrl && isSameOrigin(targetUrl, currentAppUrl))
    ) {
      return;
    }
    event.preventDefault();
    if (/^https?:\/\//i.test(targetUrl)) {
      shell.openExternal(targetUrl);
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    // Allow PDF/blob previews & same-origin popups inside a clean child window
    if (
      url.startsWith("blob:") ||
      url.startsWith("data:") ||
      (currentAppUrl && isSameOrigin(url, currentAppUrl))
    ) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 1100,
          height: 780,
          icon,
          autoHideMenuBar: true,
          webPreferences: {
            partition: PARTITION,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow = win;
  buildAppMenu();

  currentAppUrl = resolveAppUrl();
  if (!currentAppUrl) {
    loadSetupPage(win);
  } else {
    navigateToApp(win, currentAppUrl);
  }

  return win;
}

function buildAppMenu() {
  const isMac = process.platform === "darwin";
  const version = app.getVersion();

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { label: "Check for Updates…", click: () => checkForUpdates(true) },
              { label: "Change Server URL…", click: () => mainWindow && loadSetupPage(mainWindow) },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        {
          label: "Reload App",
          accelerator: "CmdOrCtrl+R",
          click: () => {
            if (!mainWindow) return;
            const loadedUrl = mainWindow.webContents.getURL() || "";
            if (currentAppUrl && isSameOrigin(loadedUrl, currentAppUrl)) {
              mainWindow.webContents.reloadIgnoringCache();
            } else if (currentAppUrl) {
              navigateToApp(mainWindow, currentAppUrl);
            } else {
              mainWindow.webContents.reloadIgnoringCache();
            }
          },
        },
        {
          label: "Open in Default Browser",
          enabled: Boolean(currentAppUrl),
          click: () => currentAppUrl && shell.openExternal(currentAppUrl),
        },
        {
          label: "Change Server URL…",
          click: () => mainWindow && loadSetupPage(mainWindow),
        },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(!app.isPackaged ? [{ type: "separator" }, { role: "toggleDevTools" }] : []),
      ],
    },
    {
      label: "Updates",
      submenu: [
        {
          label: "Check for Updates Now",
          click: () => checkForUpdates(true),
        },
        { type: "separator" },
        {
          label: `Current Version: v${version}`,
          enabled: false,
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

let isPromptingUpdate = false;

function configureAutoUpdater() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(`${BUNDLED_CONFIG.appName} — Checking for updates…`);
    }
  });

  autoUpdater.on("update-available", async (info) => {
    manualUpdateCheck = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(BUNDLED_CONFIG.appName);
    }
    if (isDownloadingUpdate || isPromptingUpdate) return;
    isPromptingUpdate = true;
    try {
      const { response } = await dialog.showMessageBox(mainWindow || undefined, {
        type: "info",
        title: "Update Available",
        message: `CorporateMart HRMS v${info.version} is available!`,
        detail: `You are currently using v${app.getVersion()}. Would you like to download and install this update now?`,
        buttons: ["Download & Update", "Later"],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        isDownloadingUpdate = true;
        autoUpdater.downloadUpdate().catch((err) => {
          isDownloadingUpdate = false;
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.setProgressBar(-1);
            mainWindow.setTitle(BUNDLED_CONFIG.appName);
          }
          dialog.showMessageBox(mainWindow || undefined, {
            type: "error",
            title: "Update Download Failed",
            message: "Could not download the update.",
            detail: err?.message || String(err),
          });
        });
      }
    } finally {
      isPromptingUpdate = false;
    }
  });

  autoUpdater.on("update-not-available", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setTitle(BUNDLED_CONFIG.appName);
    }
    if (manualUpdateCheck) {
      manualUpdateCheck = false;
      dialog.showMessageBox(mainWindow || undefined, {
        type: "info",
        title: "You're Up to Date",
        message: `CorporateMart HRMS v${app.getVersion()} is the latest version.`,
      });
    }
  });

  autoUpdater.on("download-progress", (progress) => {
    const pct = Math.max(0, Math.min(100, Math.round(progress.percent || 0)));
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(pct / 100);
      mainWindow.setTitle(`${BUNDLED_CONFIG.appName} — Downloading update (${pct}%)…`);
    }
  });

  autoUpdater.on("update-downloaded", async (info) => {
    isDownloadingUpdate = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
      mainWindow.setTitle(BUNDLED_CONFIG.appName);
    }
    const { response } = await dialog.showMessageBox(mainWindow || undefined, {
      type: "info",
      title: "Update Ready to Install",
      message: `CorporateMart HRMS v${info.version} has finished downloading.`,
      detail: "Restart the app now to apply the update. (Or choose Later to install on exit.)",
      buttons: ["Restart & Install", "Later"],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) {
      autoUpdater.quitAndInstall(false, true);
    }
  });

  autoUpdater.on("error", (err) => {
    isDownloadingUpdate = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(-1);
      mainWindow.setTitle(BUNDLED_CONFIG.appName);
    }
    if (manualUpdateCheck) {
      manualUpdateCheck = false;
      dialog.showMessageBox(mainWindow || undefined, {
        type: "warning",
        title: "Update Check Failed",
        message: "Unable to check for updates right now.",
        detail: err?.message || "Please check your internet connection and try again later.",
      });
    }
  });
}

function checkForUpdates(isManual = false) {
  if (!app.isPackaged) {
    if (isManual) {
      dialog.showMessageBox(mainWindow || undefined, {
        type: "info",
        title: "Updates Disabled in Dev Mode",
        message: "Auto-updates only run in the installed desktop app (packaged build).",
        detail: `Current dev version: v${app.getVersion()}`,
      });
    }
    return;
  }
  manualUpdateCheck = isManual;
  autoUpdater.checkForUpdates().catch(() => {
    // Handled by autoUpdater "error" event
  });
}

function scheduleUpdateChecks() {
  if (!app.isPackaged) return;
  if (BUNDLED_CONFIG.checkUpdatesOnLaunch !== false) {
    setTimeout(() => checkForUpdates(false), 5000);
  }
  const intervalHrs = Math.max(1, Number(BUNDLED_CONFIG.updateCheckIntervalHours) || 4);
  if (updateCheckTimer) clearInterval(updateCheckTimer);
  updateCheckTimer = setInterval(() => checkForUpdates(false), intervalHrs * 60 * 60 * 1000);
}

// IPC handlers restricted strictly to bundled local ui/*.html pages
ipcMain.handle("desktop:get-config", (event) => {
  if (!isLocalUiSender(event)) return null;
  return {
    appUrl: currentAppUrl || resolveAppUrl() || "",
    version: app.getVersion(),
    appName: BUNDLED_CONFIG.appName || "CorporateMart HRMS",
  };
});

ipcMain.handle("desktop:save-url", (event, rawUrl) => {
  if (!isLocalUiSender(event)) return { ok: false, error: "Forbidden" };
  const normalized = normalizeAppUrl(rawUrl);
  if (!normalized) {
    return {
      ok: false,
      error: "Please enter a valid http:// or https:// URL (e.g. https://your-app.vercel.app).",
    };
  }
  saveJsonSafe(USER_CONFIG_PATH(), { appUrl: normalized });
  if (mainWindow) {
    navigateToApp(mainWindow, normalized);
  }
  return { ok: true, appUrl: normalized };
});

ipcMain.handle("desktop:retry", (event) => {
  if (!isLocalUiSender(event)) return { ok: false };
  const url = resolveAppUrl();
  if (url && mainWindow) {
    navigateToApp(mainWindow, url);
    return { ok: true };
  }
  if (mainWindow) loadSetupPage(mainWindow);
  return { ok: false };
});

ipcMain.handle("desktop:open-setup", (event) => {
  if (!isLocalUiSender(event)) return { ok: false };
  if (mainWindow) loadSetupPage(mainWindow);
  return { ok: true };
});

ipcMain.handle("desktop:reset-url", (event) => {
  if (!isLocalUiSender(event)) return { ok: false };
  try {
    if (fs.existsSync(USER_CONFIG_PATH())) fs.unlinkSync(USER_CONFIG_PATH());
  } catch {
    // Ignore
  }
  const bundled = normalizeAppUrl(BUNDLED_CONFIG.appUrl);
  if (bundled && mainWindow) {
    navigateToApp(mainWindow, bundled);
    return { ok: true, appUrl: bundled };
  }
  return { ok: true, appUrl: "" };
});

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    configureSessionPermissions();
    // Clear only HTTP disk cache on startup so Vercel updates appear immediately (keeps cookies & 30-day login intact)
    try {
      await session.fromPartition(PARTITION).clearCache();
    } catch {
      // Non-fatal cache clear error
    }
    configureAutoUpdater();
    createMainWindow();
    scheduleUpdateChecks();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on("before-quit", () => {
    flushPersistentCookies();
  });

  app.on("window-all-closed", () => {
    if (updateCheckTimer) clearInterval(updateCheckTimer);
    flushPersistentCookies();
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
